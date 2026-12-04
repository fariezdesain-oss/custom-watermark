import { describe, expect, it, vi } from "vitest";
import {
  MAX_PRESET_COUNT,
  MAX_PRESET_FILE_BYTES,
  USER_STORAGE_QUOTA_BYTES,
} from "@/core/constants";
import type { Database } from "@/server/db";
import {
  assertPresetQuotaAvailable,
  getUserQuotaUsage,
} from "@/server/quota/quota-service";
import {
  assertUserOwnedStorageKey,
  InMemoryStorageAdapter,
  S3CompatibleStorageAdapter,
  StorageBrokerService,
} from "./storage-broker";

function createMockQuotaDb(opts: {
  usedWatermarkBytes?: number;
  presetCount?: number;
  quotaBytes?: number;
  maxPresets?: number;
}) {
  let selectCall = 0;
  const whereSpies: unknown[] = [];

  const mockDb = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn((condition: unknown) => {
          whereSpies.push(condition);
          selectCall += 1;
          const idx = selectCall % 2;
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
          return Promise.resolve([
            {
              count: opts.presetCount ?? 0,
              bytes: opts.usedWatermarkBytes ?? 0,
            },
          ]);
        }),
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

    await expect(
      broker.issueDownloadUrl({
        folder: "watermarks",
        userId: "usr_b",
        storageKey: issued.storageKey,
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_STORAGE_KEY" });

    expect(() =>
      assertUserOwnedStorageKey(
        "watermarks/usr_a/../usr_b/1234.png",
        "watermarks",
        "usr_a",
      ),
    ).toThrow();
  });
});

describe("QuotaService limits (T-014)", () => {
  it("computes user preset usage and enforces 250 MB and 20 preset limits", async () => {
    const { mockDb } = createMockQuotaDb({
      presetCount: 3,
      usedWatermarkBytes: 5_000_000,
    });
    const usage = await getUserQuotaUsage("usr_1", mockDb);
    expect(usage).toEqual({
      usedBytes: 5_000_000,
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

    const { mockDb: fullQuotaDb } = createMockQuotaDb({
      usedWatermarkBytes: USER_STORAGE_QUOTA_BYTES - 1000,
    });
    await expect(
      assertPresetQuotaAvailable("usr_1", 2000, fullQuotaDb),
    ).rejects.toMatchObject({ status: 409, code: "STORAGE_QUOTA_EXCEEDED" });
  });

  it("omits empty-payload CRC32 checksum from S3 presigned URLs and blocks .mp4 in image folders", async () => {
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
  });
});
