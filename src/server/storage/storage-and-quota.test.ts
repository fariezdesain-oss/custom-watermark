import { describe, expect, it, vi } from "vitest";
import {
  MAX_PRESET_COUNT,
  MAX_PRESET_FILE_BYTES,
  MAX_RESULT_SAVE_BYTES,
  USER_STORAGE_QUOTA_BYTES,
} from "@/core/constants";
import type { Database } from "@/server/db";
import {
  assertResultSaveQuotaAvailable,
  assertPresetQuotaAvailable,
  cleanupExpiredResults,
  getUserQuotaUsage,
} from "@/server/quota/quota-service";
import {
  assertUserOwnedStorageKey,
  buildUserObjectKey,
  InMemoryStorageAdapter,
  S3CompatibleStorageAdapter,
  StorageBrokerService,
} from "./storage-broker";

function createMockQuotaDb(opts: {
  usedWatermarkBytes?: number;
  presetCount?: number;
  usedResultBytes?: number;
  quotaBytes?: number;
  maxPresets?: number;
  expiredRows?: Array<{
    id: string;
    userId: string;
    storageKey: string;
    thumbnailStorageKey: string | null;
    fileSizeBytes: number;
    thumbnailSizeBytes: number;
  }>;
}) {
  let selectCall = 0;
  const whereSpies: unknown[] = [];

  const mockDb = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn((condition: unknown) => {
          whereSpies.push(condition);
          selectCall += 1;
          if (opts.expiredRows && selectCall === 1) {
            const p = Promise.resolve(opts.expiredRows);
            return Object.assign(p, {
              limit: vi.fn(async () => opts.expiredRows),
            });
          }
          const idx = selectCall % 3;
          if (idx === 1) {
            return {
              limit: vi.fn(async () => [
                {
                  storageQuotaBytes: opts.quotaBytes ?? USER_STORAGE_QUOTA_BYTES,
                  maxPresets: opts.maxPresets ?? MAX_PRESET_COUNT,
                },
              ]),
            };
          }
          if (idx === 2) {
            return Promise.resolve([
              {
                count: opts.presetCount ?? 0,
                bytes: opts.usedWatermarkBytes ?? 0,
              },
            ]);
          }
          return Promise.resolve([{ bytes: opts.usedResultBytes ?? 0 }]);
        }),
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn(() => ({
        where: vi.fn(async () => undefined),
      })),
    })),
  };

  return { mockDb: mockDb as unknown as Database, whereSpies };
}

describe("StorageBrokerService isolation & signed URLs (T-014)", () => {
  it("builds strictly scoped user object keys and rejects cross-tenant or traversal keys", async () => {
    const adapter = new InMemoryStorageAdapter();
    const broker = new StorageBrokerService(adapter);

    const issued = await broker.issueUploadUrl({
      folder: "watermarks",
      userId: "usr_a",
      mimeType: "image/png",
      expiresInSeconds: 600,
    });

    expect(issued.storageKey).toMatch(
      /^watermarks\/usr_a\/[0-9a-f-]{36}\.png$/,
    );
    expect(issued.expiresInSeconds).toBe(600);
    expect(issued.uploadUrl).toContain("ttl=600");

    // Cross-user access must fail cleanly
    await expect(
      broker.issueDownloadUrl({
        folder: "watermarks",
        userId: "usr_b",
        storageKey: issued.storageKey,
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_STORAGE_KEY" });

    // Wrong folder or path traversal must fail
    expect(() =>
      assertUserOwnedStorageKey(
        "results/usr_a/../usr_b/1234.png",
        "results",
        "usr_a",
      ),
    ).toThrow();

    const validKey = buildUserObjectKey("results", "usr_a", "mp4");
    adapter.seedObject(validKey, 2048, "video/mp4");

    const dl = await broker.issueDownloadUrl({
      folder: "results",
      userId: "usr_a",
      storageKey: validKey,
      filename: "clip-watermarked.mp4",
      expiresInSeconds: 1200, // clamped to 900s (15 min)
    });
    expect(dl.expiresInSeconds).toBe(900);
    expect(dl.downloadUrl).toContain("download=clip-watermarked.mp4");
  });
});

describe("QuotaAndRetentionService limits & cleanup (T-014)", () => {
  it("computes user usage and enforces 250 MB, 20 preset, and 100 MB limits", async () => {
    const { mockDb } = createMockQuotaDb({
      presetCount: 3,
      usedWatermarkBytes: 5_000_000,
      usedResultBytes: 45_000_000,
    });
    const usage = await getUserQuotaUsage("usr_1", mockDb);
    expect(usage).toEqual({
      usedBytes: 50_000_000,
      storageQuotaBytes: USER_STORAGE_QUOTA_BYTES,
      presetCount: 3,
      maxPresets: MAX_PRESET_COUNT,
    });

    const { mockDb: fullPresetsDb } = createMockQuotaDb({
      presetCount: MAX_PRESET_COUNT,
      usedWatermarkBytes: 10_000_000,
    });
    await expect(
      assertPresetQuotaAvailable("usr_1", 1024, fullPresetsDb),
    ).rejects.toMatchObject({ status: 409, code: "PRESET_LIMIT_REACHED" });

    await expect(
      assertPresetQuotaAvailable("usr_1", MAX_PRESET_FILE_BYTES + 1, mockDb),
    ).rejects.toMatchObject({ status: 413, code: "PRESET_TOO_LARGE" });

    await expect(
      assertResultSaveQuotaAvailable(
        "usr_1",
        MAX_RESULT_SAVE_BYTES + 1,
        1024,
        mockDb,
      ),
    ).rejects.toMatchObject({ status: 413, code: "RESULT_TOO_LARGE" });

    const { mockDb: fullQuotaDb } = createMockQuotaDb({
      usedResultBytes: USER_STORAGE_QUOTA_BYTES - 1000,
    });
    await expect(
      assertResultSaveQuotaAvailable("usr_1", 2000, 500, fullQuotaDb),
    ).rejects.toMatchObject({ status: 409, code: "STORAGE_QUOTA_EXCEEDED" });
  });

  it("cleans expired storage objects and marks records expired", async () => {
    const adapter = new InMemoryStorageAdapter();
    const resKey = buildUserObjectKey("results", "usr_1", "png");
    const thumbKey = buildUserObjectKey("thumbnails", "usr_1", "webp");
    adapter.seedObject(resKey, 4096, "image/png");
    adapter.seedObject(thumbKey, 512, "image/webp");

    const broker = new StorageBrokerService(adapter);
    const { mockDb } = createMockQuotaDb({
      expiredRows: [
        {
          id: "res_1",
          userId: "usr_1",
          storageKey: resKey,
          thumbnailStorageKey: thumbKey,
          fileSizeBytes: 4096,
          thumbnailSizeBytes: 512,
        },
      ],
    });

    const summary = await cleanupExpiredResults(new Date(), mockDb, broker);
    expect(summary).toEqual({ cleanedCount: 1, freedBytes: 4608 });
    expect(adapter.hasObject(resKey)).toBe(false);
    expect(adapter.hasObject(thumbKey)).toBe(false);
  });

  it("omits empty-payload CRC32 checksum from S3 presigned URLs, blocks .mp4 in image folders, and skips DB expire if S3 delete fails", async () => {
    const s3 = new S3CompatibleStorageAdapter({
      endpoint: "https://example-r2.local",
      region: "auto",
      bucket: "wm-private",
      accessKeyId: "test_ak",
      secretAccessKey: "test_sk",
    });
    const signedPut = await s3.createSignedUploadUrl({
      key: "watermarks/usr_1/11111111-1111-4111-8111-111111111111.png",
      contentType: "image/png",
      expiresInSeconds: 600,
    });
    expect(signedPut).not.toContain("x-amz-checksum-crc32");

    expect(() =>
      assertUserOwnedStorageKey(
        "watermarks/usr_1/11111111-1111-4111-8111-111111111111.mp4",
        "watermarks",
        "usr_1",
      ),
    ).toThrow();
    expect(() =>
      assertUserOwnedStorageKey(
        "thumbnails/usr_1/11111111-1111-4111-8111-111111111111.mp4",
        "thumbnails",
        "usr_1",
      ),
    ).toThrow();

    const failingAdapter = new InMemoryStorageAdapter();
    const resKey = buildUserObjectKey("results", "usr_1", "png");
    failingAdapter.deleteObject = vi.fn(async () => {
      throw new Error("R2 transient 503");
    });
    const broker = new StorageBrokerService(failingAdapter);
    const { mockDb } = createMockQuotaDb({
      expiredRows: [
        {
          id: "res_fail",
          userId: "usr_1",
          storageKey: resKey,
          thumbnailStorageKey: null,
          fileSizeBytes: 4096,
          thumbnailSizeBytes: 0,
        },
      ],
    });
    const summary = await cleanupExpiredResults(new Date(), mockDb, broker);
    expect(summary).toEqual({ cleanedCount: 0, freedBytes: 0 });
    expect(mockDb.update).not.toHaveBeenCalled();
  });

  it("cleans > 100 expired results across multiple batches (P1-8)", async () => {
    const adapter = new InMemoryStorageAdapter();
    const broker = new StorageBrokerService(adapter);

    const allExpired = Array.from({ length: 105 }, (_, i) => {
      const key = buildUserObjectKey("results", "usr_batch", "png");
      adapter.seedObject(key, 100, "image/png");
      return {
        id: `res_${i}`,
        userId: "usr_batch",
        storageKey: key,
        thumbnailStorageKey: null,
        fileSizeBytes: 100,
        thumbnailSizeBytes: 0,
      };
    });

    const batchDb = {
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            limit: vi.fn(async (lim: number) => allExpired.splice(0, lim)),
          })),
        })),
      })),
      update: vi.fn(() => ({
        set: vi.fn(() => ({
          where: vi.fn(async () => undefined),
        })),
      })),
    } as unknown as Database;

    const summary = await cleanupExpiredResults(new Date(), batchDb, broker);
    expect(summary).toEqual({ cleanedCount: 105, freedBytes: 10500 });
  });
});
