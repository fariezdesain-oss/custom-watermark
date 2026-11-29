import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain";
import { AppApiError } from "@/server/http";

const USER_A = "11111111-1111-4111-8111-111111111111";
const RESULT_ID = "aaaa1111-1111-4111-8111-111111111111";

const mockRequireUser = vi.fn();
const mockListResults = vi.fn();
const mockPresignResult = vi.fn();
const mockConfirmResult = vi.fn();
const mockIssueDownload = vi.fn();
const mockDeleteResult = vi.fn();
const mockCleanupExpired = vi.fn();

vi.mock("@/server/auth", () => ({
  requireAuthenticatedUser: () => mockRequireUser(),
  createSupabaseAdminClient: vi.fn(() => ({})),
}));

vi.mock("@/server/quota", () => ({
  createQuotaService: vi.fn(() => ({
    cleanupExpiredResults: mockCleanupExpired,
  })),
}));

vi.mock("@/server/storage", () => ({
  createStorageBrokerFromEnv: vi.fn(() => ({
    deleteSystemObject: vi.fn(async () => undefined),
  })),
}));

vi.mock("@/server/results", () => ({
  createResultHistoryService: vi.fn(async () => ({
    listResults: mockListResults,
    presignResultUpload: mockPresignResult,
    confirmResultUpload: mockConfirmResult,
    issueDownloadUrl: mockIssueDownload,
    deleteResult: mockDeleteResult,
  })),
}));

import { GET as listResults } from "./route";
import { POST as presignResult } from "./presign/route";
import { POST as confirmResult } from "./confirm/route";
import { GET as downloadResult } from "./[id]/download/route";
import { DELETE as deleteResult } from "./[id]/route";
import { POST as cronCleanup } from "../cron/cleanup/route";

describe("/api/results/* and /api/cron/cleanup route handlers", () => {
  const prevCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({
      id: USER_A,
      email: "user@example.com",
      display_name: "User",
    });
    process.env.CRON_SECRET = "super-secret-cron-token";
  });

  afterEach(() => {
    process.env.CRON_SECRET = prevCronSecret;
  });

  it("GET /api/results supports filters and rejects unauthenticated requests", async () => {
    mockRequireUser.mockRejectedValueOnce(
      new AppApiError("UNAUTHORIZED", "Login diperlukan.", 401),
    );
    const unauth = await listResults(new Request("http://localhost/api/results"));
    expect(unauth.status).toBe(401);

    mockListResults.mockResolvedValueOnce({
      items: [],
      usage: {
        used_bytes: 0,
        storage_quota_bytes: 262_144_000,
        preset_count: 0,
        max_presets: 20,
      },
    });
    const ok = await listResults(
      new Request("http://localhost/api/results?media_type=video&q=promo&limit=10"),
    );
    expect(ok.status).toBe(200);
    expect(mockListResults).toHaveBeenCalledWith(
      USER_A,
      expect.objectContaining({ media_type: "video", q: "promo", limit: 10 }),
    );
  });

  it("POST /api/results/presign returns 413 >100MB, 200 valid, and confirm returns 201", async () => {
    const oversized = await presignResult(
      new Request("http://localhost/api/results/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          media_type: "video",
          original_filename: "huge.mp4",
          output_format: "mp4",
          mime_type: "video/mp4",
          file_size_bytes: 105 * 1024 * 1024,
          thumbnail_size_bytes: 0,
          config_snapshot: DEFAULT_WATERMARK_CONFIG,
        }),
      }),
    );
    expect(oversized.status).toBe(413);

    mockPresignResult.mockResolvedValueOnce({
      result_id: RESULT_ID,
      storage_key: `results/${USER_A}/${RESULT_ID}.png`,
      upload_url: "https://r2.example.test/put/result",
      thumbnail_storage_key: null,
      thumbnail_upload_url: null,
      expires_in_seconds: 600,
    });

    const valid = await presignResult(
      new Request("http://localhost/api/results/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          media_type: "image",
          original_filename: "foto.jpg",
          output_format: "png",
          mime_type: "image/png",
          file_size_bytes: 500_000,
          thumbnail_size_bytes: 0,
          config_snapshot: DEFAULT_WATERMARK_CONFIG,
        }),
      }),
    );
    expect(valid.status).toBe(200);

    mockConfirmResult.mockResolvedValueOnce({
      item: { id: RESULT_ID },
      usage: {
        used_bytes: 500_000,
        storage_quota_bytes: 262_144_000,
        preset_count: 0,
        max_presets: 20,
      },
    });
    const confirmed = await confirmResult(
      new Request("http://localhost/api/results/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ result_id: RESULT_ID }),
      }),
    );
    expect(confirmed.status).toBe(201);
  });

  it("GET /api/results/[id]/download & DELETE /api/results/[id] work and POST /api/cron/cleanup checks CRON_SECRET", async () => {
    mockIssueDownload.mockResolvedValueOnce({
      download_url: "https://r2.example.test/get/dl",
      filename: "foto-watermark.png",
      expires_in_seconds: 600,
    });
    const dl = await downloadResult(
      new Request(`http://localhost/api/results/${RESULT_ID}/download`),
      { params: Promise.resolve({ id: RESULT_ID }) },
    );
    expect(dl.status).toBe(200);

    mockDeleteResult.mockResolvedValueOnce({
      deleted_id: RESULT_ID,
      usage: {
        used_bytes: 0,
        storage_quota_bytes: 262_144_000,
        preset_count: 0,
        max_presets: 20,
      },
    });
    const del = await deleteResult(
      new Request(`http://localhost/api/results/${RESULT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: RESULT_ID }) },
    );
    expect(del.status).toBe(200);

    const badCron = await cronCleanup(
      new Request("http://localhost/api/cron/cleanup", {
        method: "POST",
        headers: { Authorization: "Bearer wrong-token" },
      }),
    );
    expect(badCron.status).toBe(401);

    mockCleanupExpired.mockResolvedValueOnce({
      cleaned_count: 3,
      freed_bytes: 4_500_000,
    });
    const goodCron = await cronCleanup(
      new Request("http://localhost/api/cron/cleanup", {
        method: "POST",
        headers: { Authorization: "Bearer super-secret-cron-token" },
      }),
    );
    expect(goodCron.status).toBe(200);
    expect(await goodCron.json()).toEqual({
      cleaned_count: 3,
      freed_bytes: 4_500_000,
    });
  });
});

