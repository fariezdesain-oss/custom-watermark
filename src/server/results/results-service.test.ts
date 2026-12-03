import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  MAX_PRESET_COUNT,
  MAX_RESULT_SAVE_BYTES,
  RESULT_RETENTION_DAYS,
  USER_STORAGE_QUOTA_BYTES,
} from "@/core/constants";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import type { Database } from "@/server/db";
import { ApiHttpError } from "@/server/http/api-response";
import {
  InMemoryStorageAdapter,
  StorageBrokerService,
} from "@/server/storage/storage-broker";
import {
  handleConfirmResult,
  handleCronCleanup,
  handleDeleteResult,
  handleDownloadResult,
  handleListResults,
  handlePresignResult,
  type ResultServiceDeps,
} from "./results-service";

interface MockResultRow {
  id: string;
  userId: string;
  watermarkId: string | null;
  mediaType: string;
  originalFilename: string;
  outputFormat: string;
  mimeType: string;
  storageKey: string;
  thumbnailStorageKey: string | null;
  fileSizeBytes: number;
  thumbnailSizeBytes: number;
  width: number | null;
  height: number | null;
  durationSeconds: string | null;
  configSnapshot: unknown;
  status: string;
  createdAt: Date;
  expiresAt: Date;
}

function createResultsHarness(initialUserId: string | null = "usr_owner") {
  let activeUserId = initialUserId;
  let currentNow = new Date("2026-12-01T10:00:00.000Z");

  const adapter = new InMemoryStorageAdapter();
  const broker = new StorageBrokerService(adapter);
  const rows: MockResultRow[] = [];

  const createWhereResult = <T>(
    listResolver: () => T[],
    opts?: { singleRow?: T | null },
  ) => {
    const promise = Promise.resolve(listResolver());
    return {
      orderBy: vi.fn(() => ({
        limit: vi.fn((lim: number) => ({
          offset: vi.fn(async (off: number) =>
            listResolver().slice(off, off + lim),
          ),
        })),
      })),
      limit: vi.fn(async (lim: number) => listResolver().slice(0, lim)),
      returning: vi.fn(async () => (opts?.singleRow ? [opts.singleRow] : listResolver())),
      then: promise.then.bind(promise),
      catch: promise.catch.bind(promise),
      finally: promise.finally.bind(promise),
    };
  };

  const mockDb = {
    select: vi.fn((shape?: Record<string, unknown>) => ({
      from: vi.fn(() => ({
        where: vi.fn(() => {
          if (shape && "storageQuotaBytes" in shape) {
            return createWhereResult(() => [
              {
                storageQuotaBytes: USER_STORAGE_QUOTA_BYTES,
                maxPresets: MAX_PRESET_COUNT,
              },
            ]);
          }
          if (shape && "count" in shape && "bytes" in shape) {
            return createWhereResult(() => [{ count: 0, bytes: 0 }]);
          }
          if (shape && "bytes" in shape) {
            const bytes = rows
              .filter(
                (r) =>
                  r.userId === activeUserId &&
                  (r.status === "ready" ||
                    (r.status === "pending_upload" &&
                      r.expiresAt.getTime() > currentNow.getTime())),
              )
              .reduce((sum, r) => sum + r.fileSizeBytes + r.thumbnailSizeBytes, 0);
            return createWhereResult(() => [{ bytes }]);
          }
          if (shape && "count" in shape) {
            const ready = rows.filter(
              (r) =>
                r.userId === activeUserId &&
                r.status === "ready" &&
                r.expiresAt.getTime() > currentNow.getTime(),
            );
            return createWhereResult(() => [{ count: ready.length }]);
          }
          if (shape && "storageKey" in shape && !("originalFilename" in shape)) {
            const expired = rows.filter(
              (r) =>
                r.expiresAt.getTime() <= currentNow.getTime() &&
                r.status !== "deleted" &&
                r.status !== "expired",
            );
            return createWhereResult(() => expired);
          }

          return createWhereResult(() =>
            rows.filter(
              (r) =>
                r.userId === activeUserId &&
                r.status !== "deleted" &&
                r.status !== "expired",
            ),
          );
        }),
      })),
    })),
    insert: vi.fn(() => ({
      values: vi.fn(async (vals: MockResultRow) => {
        rows.push({ ...vals });
        return [vals];
      }),
    })),
    update: vi.fn(() => ({
      set: vi.fn((patch: Partial<MockResultRow>) => ({
        where: vi.fn(() => {
          const target =
            rows.find((r) => r.userId === activeUserId) ??
            rows.find(
              (r) =>
                r.expiresAt.getTime() <= currentNow.getTime() &&
                r.status !== "deleted" &&
                r.status !== "expired",
            ) ??
            null;
          if (target) {
            Object.assign(target, patch);
          }
          return createWhereResult(() => (target ? [target] : []), {
            singleRow: target,
          });
        }),
      })),
    })),
    delete: vi.fn(() => ({
      where: vi.fn(async () => {
        const idx = rows.findIndex((r) => r.userId === activeUserId);
        if (idx >= 0) {
          rows.splice(idx, 1);
        }
        return [];
      }),
    })),
  } as unknown as Database;

  const deps: ResultServiceDeps = {
    db: mockDb,
    broker,
    requireUser: async () => {
      if (!activeUserId) {
        throw new ApiHttpError(401, "UNAUTHORIZED", "Silakan login terlebih dahulu.");
      }
      return {
        sessionId: "sess_test",
        user: {
          id: activeUserId,
          email: `${activeUserId}@example.com`,
          displayName: activeUserId,
          image: null,
        },
      };
    },
    now: () => currentNow,
    cronSecret: "super-secret-cron-token",
  };

  return {
    deps,
    adapter,
    rows,
    setActiveUser: (uid: string | null) => {
      activeUserId = uid;
    },
    setNow: (date: Date) => {
      currentNow = date;
    },
  };
}

describe("results-service & cron retention (T-017)", () => {
  it("menolak seluruh endpoint privat saat belum terautentikasi (401)", async () => {
    const { deps } = createResultsHarness(null);

    const listRes = await handleListResults(
      new Request("http://localhost:3000/api/results"),
      deps,
    );
    expect(listRes.status).toBe(401);

    const presignRes = await handlePresignResult(
      new Request("http://localhost:3000/api/results/presign", {
        method: "POST",
        body: JSON.stringify({}),
      }),
      deps,
    );
    expect(presignRes.status).toBe(401);

    const downloadRes = await handleDownloadResult(
      new Request(`http://localhost:3000/api/results/${randomUUID()}/download`),
      randomUUID(),
      deps,
    );
    expect(downloadRes.status).toBe(401);
  });

  it("menolak file > 100 MB (413) dan kuota total > 250 MB (409)", async () => {
    const { deps, rows } = createResultsHarness("usr_quota");

    const tooLargeRes = await handlePresignResult(
      new Request("http://localhost:3000/api/results/presign", {
        method: "POST",
        body: JSON.stringify({
          media_type: "video",
          original_filename: "clip.mp4",
          output_format: "mp4",
          mime_type: "video/mp4",
          file_size_bytes: MAX_RESULT_SAVE_BYTES + 1,
          thumbnail_size_bytes: 1024,
          config_snapshot: DEFAULT_WATERMARK_CONFIG,
        }),
      }),
      deps,
    );
    expect(tooLargeRes.status).toBe(413);

    rows.push({
      id: randomUUID(),
      userId: "usr_quota",
      watermarkId: null,
      mediaType: "video",
      originalFilename: "existing-huge.mp4",
      outputFormat: "mp4",
      mimeType: "video/mp4",
      storageKey: "results/usr_quota/existing.mp4",
      thumbnailStorageKey: null,
      fileSizeBytes: USER_STORAGE_QUOTA_BYTES - 1024,
      thumbnailSizeBytes: 0,
      width: 1920,
      height: 1080,
      durationSeconds: "12.5",
      configSnapshot: DEFAULT_WATERMARK_CONFIG,
      status: "ready",
      createdAt: new Date("2026-12-01T00:00:00Z"),
      expiresAt: new Date("2026-12-31T00:00:00Z"),
    });

    const quotaExceededRes = await handlePresignResult(
      new Request("http://localhost:3000/api/results/presign", {
        method: "POST",
        body: JSON.stringify({
          media_type: "image",
          original_filename: "banner.png",
          output_format: "png",
          mime_type: "image/png",
          file_size_bytes: 2048,
          thumbnail_size_bytes: 512,
          config_snapshot: DEFAULT_WATERMARK_CONFIG,
        }),
      }),
      deps,
    );
    expect(quotaExceededRes.status).toBe(409);
  });

  it("menjalankan alur presign -> confirm (+30 hari) -> signed attachment download -> isolasi user -> delete", async () => {
    const { deps, adapter, setActiveUser } = createResultsHarness("usr_owner");

    const presignRes = await handlePresignResult(
      new Request("http://localhost:3000/api/results/presign", {
        method: "POST",
        body: JSON.stringify({
          media_type: "image",
          original_filename: "katalog produk.png",
          output_format: "webp",
          mime_type: "image/webp",
          file_size_bytes: 51200,
          thumbnail_size_bytes: 4096,
          width: 1200,
          height: 800,
          config_snapshot: DEFAULT_WATERMARK_CONFIG,
        }),
      }),
      deps,
    );
    expect(presignRes.status).toBe(200);
    const presignData = (await presignRes.json()) as {
      result_id: string;
      storage_key: string;
      thumbnail_storage_key: string;
    };
    expect(presignData.storage_key).toMatch(/^results\/usr_owner\/.*\.webp$/);
    expect(presignData.thumbnail_storage_key).toMatch(
      /^thumbnails\/usr_owner\/.*\.webp$/,
    );

    adapter.seedObject(presignData.storage_key, 51200, "image/webp");
    adapter.seedObject(presignData.thumbnail_storage_key, 4096, "image/webp");

    const confirmRes = await handleConfirmResult(
      new Request("http://localhost:3000/api/results/confirm", {
        method: "POST",
        body: JSON.stringify({ result_id: presignData.result_id }),
      }),
      deps,
    );
    expect(confirmRes.status).toBe(201);
    const confirmData = (await confirmRes.json()) as {
      item: { id: string; days_remaining: number };
    };
    expect(confirmData.item.days_remaining).toBe(RESULT_RETENTION_DAYS);

    const downloadRes = await handleDownloadResult(
      new Request(
        `http://localhost:3000/api/results/${presignData.result_id}/download`,
      ),
      presignData.result_id,
      deps,
    );
    expect(downloadRes.status).toBe(200);
    const downloadData = (await downloadRes.json()) as {
      download_url: string;
      filename: string;
    };
    expect(downloadData.filename).toBe("katalog-produk-watermarked.webp");
    expect(downloadData.download_url).toContain("download=");

    setActiveUser("usr_intruder");
    const foreignDownload = await handleDownloadResult(
      new Request(
        `http://localhost:3000/api/results/${presignData.result_id}/download`,
      ),
      presignData.result_id,
      deps,
    );
    expect(foreignDownload.status).toBe(404);

    const foreignDelete = await handleDeleteResult(
      new Request(
        `http://localhost:3000/api/results/${presignData.result_id}`,
        { method: "DELETE" },
      ),
      presignData.result_id,
      deps,
    );
    expect(foreignDelete.status).toBe(404);

    setActiveUser("usr_owner");
    const ownerDelete = await handleDeleteResult(
      new Request(
        `http://localhost:3000/api/results/${presignData.result_id}`,
        { method: "DELETE" },
      ),
      presignData.result_id,
      deps,
    );
    expect(ownerDelete.status).toBe(200);
    expect((await adapter.headObject(presignData.storage_key)).exists).toBe(
      false,
    );
  });

  it("memvalidasi Bearer CRON_SECRET dan membersihkan record kedaluwarsa > 30 hari", async () => {
    const { deps, adapter, rows, setNow } = createResultsHarness("usr_cron");

    const objUuid = randomUUID();
    const storageKey = `results/usr_cron/${objUuid}.mp4`;
    const thumbKey = `thumbnails/usr_cron/${objUuid}.webp`;
    adapter.seedObject(storageKey, 102400, "video/mp4");
    adapter.seedObject(thumbKey, 2048, "image/webp");

    rows.push({
      id: randomUUID(),
      userId: "usr_cron",
      watermarkId: null,
      mediaType: "video",
      originalFilename: "old-promo.mp4",
      outputFormat: "mp4",
      mimeType: "video/mp4",
      storageKey,
      thumbnailStorageKey: thumbKey,
      fileSizeBytes: 102400,
      thumbnailSizeBytes: 2048,
      width: 1280,
      height: 720,
      durationSeconds: "10",
      configSnapshot: DEFAULT_WATERMARK_CONFIG,
      status: "ready",
      createdAt: new Date("2026-10-01T00:00:00Z"),
      expiresAt: new Date("2026-10-31T00:00:00Z"),
    });

    setNow(new Date("2026-12-01T10:00:00Z"));

    const unauthorized = await handleCronCleanup(
      new Request("http://localhost:3000/api/cron/cleanup", {
        method: "POST",
        headers: { authorization: "Bearer wrong-secret" },
      }),
      deps,
    );
    expect(unauthorized.status).toBe(401);

    const authorized = await handleCronCleanup(
      new Request("http://localhost:3000/api/cron/cleanup", {
        method: "POST",
        headers: { authorization: "Bearer super-secret-cron-token" },
      }),
      deps,
    );
    expect(authorized.status).toBe(200);
    const body = (await authorized.json()) as {
      cleaned_count: number;
      freed_bytes: number;
    };
    expect(body.cleaned_count).toBe(1);
    expect(body.freed_bytes).toBe(104448);
    expect((await adapter.headObject(storageKey)).exists).toBe(false);
    expect((await adapter.headObject(thumbKey)).exists).toBe(false);
  });

  it("validates image format/mime match, empty ?limit=, real S3 contentLength, and rejects re-confirming ready results", async () => {
    const { deps, adapter } = createResultsHarness("usr_owner");

    const listEmptyLimit = await handleListResults(
      new Request("http://localhost:3000/api/results?limit="),
      deps,
    );
    expect(listEmptyLimit.status).toBe(200);

    const mismatchRes = await handlePresignResult(
      new Request("http://localhost:3000/api/results/presign", {
        method: "POST",
        body: JSON.stringify({
          media_type: "image",
          original_filename: "foto.png",
          output_format: "png",
          mime_type: "image/jpeg",
          file_size_bytes: 2048,
          config_snapshot: DEFAULT_WATERMARK_CONFIG,
        }),
      }),
      deps,
    );
    expect(mismatchRes.status).toBe(400);

    const okPresign = await handlePresignResult(
      new Request("http://localhost:3000/api/results/presign", {
        method: "POST",
        body: JSON.stringify({
          media_type: "image",
          original_filename: "foto.png",
          output_format: "png",
          mime_type: "image/png",
          file_size_bytes: 100,
          thumbnail_size_bytes: 0,
          config_snapshot: DEFAULT_WATERMARK_CONFIG,
        }),
      }),
      deps,
    );
    expect(okPresign.status).toBe(200);
    const okData = (await okPresign.json()) as {
      result_id: string;
      storage_key: string;
    };

    // Actual uploaded S3 file is 4096 bytes image/png (even though presign claimed 100)
    adapter.seedObject(okData.storage_key, 4096, "image/png");
    const firstConfirm = await handleConfirmResult(
      new Request("http://localhost:3000/api/results/confirm", {
        method: "POST",
        body: JSON.stringify({ result_id: okData.result_id }),
      }),
      deps,
    );
    expect(firstConfirm.status).toBe(201);
    const firstBody = (await firstConfirm.json()) as {
      item: { file_size_bytes: number };
    };
    expect(firstBody.item.file_size_bytes).toBe(4096);

    // Re-confirming an already-ready result to extend 30-day retention must fail (409)
    const reconfirm = await handleConfirmResult(
      new Request("http://localhost:3000/api/results/confirm", {
        method: "POST",
        body: JSON.stringify({ result_id: okData.result_id }),
      }),
      deps,
    );
    expect(reconfirm.status).toBe(409);
  });

  it("supports image/png thumbnail_mime_type fallback and expires pending_upload in 30 minutes (P1-2, P1-7)", async () => {
    const { deps, adapter, rows, setNow } = createResultsHarness("usr_thumb");

    const presignRes = await handlePresignResult(
      new Request("http://localhost:3000/api/results/presign", {
        method: "POST",
        body: JSON.stringify({
          media_type: "image",
          original_filename: "safari-shot.png",
          output_format: "png",
          mime_type: "image/png",
          file_size_bytes: 50_000,
          thumbnail_size_bytes: 5_000,
          thumbnail_mime_type: "image/png",
          config_snapshot: DEFAULT_WATERMARK_CONFIG,
        }),
      }),
      deps,
    );
    expect(presignRes.status).toBe(200);
    const data = (await presignRes.json()) as {
      result_id: string;
      storage_key: string;
      thumbnail_storage_key: string;
      thumbnail_mime_type: string;
    };
    expect(data.thumbnail_mime_type).toBe("image/png");
    expect(data.thumbnail_storage_key.endsWith(".png")).toBe(true);

    const pendingRow = rows.find((r) => r.id === data.result_id)!;
    expect(pendingRow.expiresAt.getTime() - pendingRow.createdAt.getTime()).toBe(
      30 * 60 * 1000,
    );

    // Advance clock past 30 minutes without confirming: pending_upload no longer blocks quota
    setNow(new Date(pendingRow.createdAt.getTime() + 31 * 60 * 1000));
    const listAfterExpire = await handleListResults(
      new Request("http://localhost:3000/api/results"),
      deps,
    );
    const listData = (await listAfterExpire.json()) as {
      usage: { used_bytes: number };
    };
    expect(listData.usage.used_bytes).toBe(0);

    // Cron cleanup purges expired pending_upload
    adapter.seedObject(data.storage_key, 50_000, "image/png");
    adapter.seedObject(data.thumbnail_storage_key, 5_000, "image/png");
    const cronRes = await handleCronCleanup(
      new Request("http://localhost:3000/api/cron/cleanup", {
        method: "GET",
        headers: { authorization: "Bearer super-secret-cron-token" },
      }),
      deps,
    );
    expect(cronRes.status).toBe(200);
    const cronBody = (await cronRes.json()) as { cleaned_count: number };
    expect(cronBody.cleaned_count).toBe(1);
  });
});
