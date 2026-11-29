import { describe, expect, it, vi } from "vitest";
import type { ResultRow } from "@/core/domain";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain";
import { AppApiError } from "../http";
import type { QuotaAndRetentionService } from "../quota";
import type { StorageBrokerService } from "../storage";
import { ResultHistoryService, type ResultRepository } from "./result-service";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const RESULT_1 = "aaaa1111-1111-4111-8111-111111111111";

function makeRow(overrides: Partial<ResultRow> = {}): ResultRow {
  return {
    id: RESULT_1,
    user_id: USER_A,
    watermark_id: null,
    media_type: "image",
    original_filename: "produk-katalog.jpg",
    output_format: "png",
    mime_type: "image/png",
    storage_key: `results/${USER_A}/${RESULT_1}.png`,
    thumbnail_storage_key: `thumbnails/${USER_A}/${RESULT_1}.webp`,
    file_size_bytes: 512_000,
    thumbnail_size_bytes: 18_000,
    width: 1920,
    height: 1080,
    duration_seconds: null,
    config_snapshot: DEFAULT_WATERMARK_CONFIG,
    status: "ready",
    created_at: "2026-11-29T10:00:00.000Z",
    expires_at: "2026-12-29T10:00:00.000Z",
    ...overrides,
  };
}

function makeDeps() {
  const rows: ResultRow[] = [makeRow()];

  const repo: ResultRepository = {
    listReadyByUser: vi.fn(async (userId, query) =>
      rows.filter((row) => {
        if (row.user_id !== userId || row.status !== "ready") return false;
        if (query.media_type && row.media_type !== query.media_type) return false;
        if (
          query.q &&
          !row.original_filename.toLowerCase().includes(query.q.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    ),
    findByIdForUser: vi.fn(
      async (userId, id) =>
        rows.find((row) => row.user_id === userId && row.id === id) ?? null,
    ),
    createPendingResult: vi.fn(async (input) => {
      const created: ResultRow = {
        ...input,
        status: "pending_upload",
        created_at: "2026-11-29T12:00:00.000Z",
        expires_at: "2026-12-29T12:00:00.000Z",
      };
      rows.push(created);
      return created;
    }),
    markReady: vi.fn(async (userId, id, update) => {
      const target = rows.find((r) => r.user_id === userId && r.id === id);
      if (!target) return null;
      target.status = "ready";
      target.file_size_bytes = update.file_size_bytes;
      target.thumbnail_storage_key = update.thumbnail_storage_key;
      target.thumbnail_size_bytes = update.thumbnail_size_bytes;
      target.expires_at = update.expires_at;
      return target;
    }),
    deleteResult: vi.fn(async (userId, id) => {
      const idx = rows.findIndex((r) => r.user_id === userId && r.id === id);
      if (idx === -1) return null;
      const [removed] = rows.splice(idx, 1);
      return removed ?? null;
    }),
  };

  const storage = {
    issueSignedUploadUrl: vi.fn(async ({ folder, userId, objectId, extension }) => ({
      storageKey: `${folder}/${userId}/${objectId}.${extension}`,
      uploadUrl: `https://r2.example.test/put/${folder}/${userId}/${objectId}.${extension}`,
      expiresInSeconds: 600,
    })),
    issueSignedDownloadUrl: vi.fn(async ({ storageKey, downloadFilename }) => ({
      url: `https://r2.example.test/get/${storageKey}${downloadFilename ? `?dl=${downloadFilename}` : ""}`,
      expiresInSeconds: 600,
    })),
    headOwnedObject: vi.fn(async () => ({
      exists: true,
      contentLength: 400_000,
    })),
    deleteOwnedObject: vi.fn(async () => undefined),
  } as unknown as StorageBrokerService;

  const usage = {
    used_bytes: 530_000,
    storage_quota_bytes: 262_144_000,
    preset_count: 1,
    max_presets: 20,
  };

  const quota = {
    getUsage: vi.fn(async () => usage),
    assertCanSaveResult: vi.fn(async (_userId: string, bytes: number) => {
      if (bytes > 100 * 1024 * 1024) {
        throw new AppApiError("PAYLOAD_TOO_LARGE", "Max 100 MB", 413);
      }
      return usage;
    }),
  } as unknown as QuotaAndRetentionService;

  const service = new ResultHistoryService(repo, storage, quota);
  return { service, repo, storage, quota, rows };
}

describe("ResultHistoryService", () => {
  it("lists results with search/media filter, signed thumbnail_url, and days_remaining", async () => {
    const { service } = makeDeps();
    const res = await service.listResults(
      USER_A,
      { media_type: "image", q: "katalog", limit: 24, offset: 0 },
      new Date("2026-12-09T10:00:00.000Z"),
    );

    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.thumbnail_url).toContain(`thumbnails/${USER_A}/`);
    expect(res.items[0]?.days_remaining).toBe(20);
  });

  it("presigns result + thumbnail upload and confirms ready with +30 days retention", async () => {
    const { service, storage } = makeDeps();

    const presign = await service.presignResultUpload(USER_A, {
      media_type: "video",
      original_filename: "clip-demo.mp4",
      output_format: "mp4",
      mime_type: "video/mp4",
      file_size_bytes: 2_000_000,
      thumbnail_size_bytes: 15_000,
      width: 1280,
      height: 720,
      duration_seconds: 12.5,
      config_snapshot: DEFAULT_WATERMARK_CONFIG,
    });

    expect(presign.storage_key).toContain(`results/${USER_A}/${presign.result_id}.mp4`);
    expect(presign.thumbnail_upload_url).toContain(`thumbnails/${USER_A}/`);

    const confirmed = await service.confirmResultUpload(
      USER_A,
      presign.result_id,
    );
    expect(confirmed.item.id).toBe(presign.result_id);
    expect(confirmed.item.days_remaining).toBeGreaterThanOrEqual(29);

    vi.mocked(storage.headOwnedObject).mockResolvedValueOnce(null);
    await expect(
      service.confirmResultUpload(USER_A, presign.result_id),
    ).rejects.toMatchObject({ status: 400, code: "UPLOAD_NOT_FOUND" });
  });

  it("enforces user isolation on download and deletes storage objects on delete", async () => {
    const { service, storage } = makeDeps();

    await expect(
      service.issueDownloadUrl(USER_B, RESULT_1),
    ).rejects.toMatchObject({ status: 404 });

    const dl = await service.issueDownloadUrl(USER_A, RESULT_1);
    expect(dl.filename).toBe("produk-katalog-watermark.png");
    expect(dl.download_url).toContain("dl=produk-katalog-watermark.png");

    await service.deleteResult(USER_A, RESULT_1);
    expect(storage.deleteOwnedObject).toHaveBeenCalledWith(
      USER_A,
      "results",
      `results/${USER_A}/${RESULT_1}.png`,
    );
    expect(storage.deleteOwnedObject).toHaveBeenCalledWith(
      USER_A,
      "thumbnails",
      `thumbnails/${USER_A}/${RESULT_1}.webp`,
    );
  });
});

