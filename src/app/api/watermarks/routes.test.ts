import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppApiError } from "@/server/http";

const USER_A = "11111111-1111-4111-8111-111111111111";
const PRESET_ID = "aaaa1111-1111-4111-8111-111111111111";

const mockRequireUser = vi.fn();
const mockPresign = vi.fn();
const mockConfirm = vi.fn();
const mockList = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();

vi.mock("@/server/auth", () => ({
  requireAuthenticatedUser: () => mockRequireUser(),
}));

vi.mock("@/server/watermarks", () => ({
  createWatermarkPresetService: vi.fn(async () => ({
    listPresets: mockList,
    presignPresetUpload: mockPresign,
    confirmPresetUpload: mockConfirm,
    updatePreset: mockUpdate,
    deletePreset: mockDelete,
  })),
}));

import { GET as listWatermarks } from "./route";
import { POST as presignWatermark } from "./presign/route";
import { POST as confirmWatermark } from "./confirm/route";
import { PATCH as patchWatermark, DELETE as deleteWatermark } from "./[id]/route";

describe("/api/watermarks/* route handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({
      id: USER_A,
      email: "user@example.com",
      display_name: "User",
    });
  });

  it("GET /api/watermarks returns 401 when unauthenticated and 200 items + usage when authenticated", async () => {
    mockRequireUser.mockRejectedValueOnce(
      new AppApiError("UNAUTHORIZED", "Login diperlukan.", 401),
    );
    const unauth = await listWatermarks();
    expect(unauth.status).toBe(401);

    mockList.mockResolvedValueOnce({
      items: [],
      usage: {
        used_bytes: 0,
        storage_quota_bytes: 262_144_000,
        preset_count: 0,
        max_presets: 20,
      },
    });
    const ok = await listWatermarks();
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.items).toEqual([]);
    expect(body.usage.max_presets).toBe(20);
  });

  it("POST /api/watermarks/presign rejects >10MB with 413, invalid MIME with 400, and 21st preset with 409", async () => {
    const tooLarge = await presignWatermark(
      new Request("http://localhost/api/watermarks/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Big Logo",
          mime_type: "image/png",
          file_size_bytes: 11 * 1024 * 1024,
          width: 1000,
          height: 1000,
        }),
      }),
    );
    expect(tooLarge.status).toBe(413);

    const badMime = await presignWatermark(
      new Request("http://localhost/api/watermarks/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "SVG Logo",
          mime_type: "image/svg+xml",
          file_size_bytes: 1024,
          width: 100,
          height: 100,
        }),
      }),
    );
    expect(badMime.status).toBe(400);

    mockPresign.mockRejectedValueOnce(
      new AppApiError("PRESET_LIMIT_EXCEEDED", "Batas 20 preset", 409),
    );
    const limit21 = await presignWatermark(
      new Request("http://localhost/api/watermarks/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Logo 21",
          mime_type: "image/png",
          file_size_bytes: 1024,
          width: 100,
          height: 100,
        }),
      }),
    );
    expect(limit21.status).toBe(409);
  });

  it("POST /api/watermarks/confirm returns 201 and PATCH/DELETE [id] validate UUID + ownership", async () => {
    mockConfirm.mockResolvedValueOnce({
      item: {
        id: PRESET_ID,
        name: "WM",
        mime_type: "image/png",
        file_size_bytes: 1024,
        width: 100,
        height: 100,
        is_default: true,
        preview_url: "https://example.test/signed",
        created_at: "2026-11-29T10:00:00.000Z",
      },
    });

    const confirmRes = await confirmWatermark(
      new Request("http://localhost/api/watermarks/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storage_key: `watermarks/${USER_A}/bbbb2222-2222-4222-8222-222222222222.png`,
          name: "WM",
          mime_type: "image/png",
          file_size_bytes: 1024,
          width: 100,
          height: 100,
          set_as_default: true,
        }),
      }),
    );
    expect(confirmRes.status).toBe(201);

    const invalidId = await patchWatermark(
      new Request("http://localhost/api/watermarks/bad-id", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Rename" }),
      }),
      { params: Promise.resolve({ id: "bad-id" }) },
    );
    expect(invalidId.status).toBe(400);

    mockDelete.mockResolvedValueOnce({
      deleted_id: PRESET_ID,
      usage: {
        used_bytes: 0,
        storage_quota_bytes: 262_144_000,
        preset_count: 0,
        max_presets: 20,
      },
    });
    const delRes = await deleteWatermark(
      new Request(`http://localhost/api/watermarks/${PRESET_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: PRESET_ID }) },
    );
    expect(delRes.status).toBe(200);
  });
});

