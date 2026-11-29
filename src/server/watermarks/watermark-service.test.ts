import { describe, expect, it, vi } from "vitest";
import type { WatermarkPresetRow } from "@/core/domain";
import { AppApiError } from "../http";
import type { QuotaAndRetentionService } from "../quota";
import type { StorageBrokerService } from "../storage";
import {
  WatermarkPresetService,
  type WatermarkRepository,
} from "./watermark-service";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const PRESET_1 = "aaaa1111-1111-4111-8111-111111111111";
const OBJ_1 = "bbbb2222-2222-4222-8222-222222222222";

function makePresetRow(
  overrides: Partial<WatermarkPresetRow> = {},
): WatermarkPresetRow {
  return {
    id: PRESET_1,
    user_id: USER_A,
    name: "Logo Studio",
    storage_key: `watermarks/${USER_A}/${OBJ_1}.png`,
    mime_type: "image/png",
    file_size_bytes: 120_000,
    width: 600,
    height: 200,
    is_default: false,
    created_at: "2026-11-29T10:00:00.000Z",
    updated_at: "2026-11-29T10:00:00.000Z",
    ...overrides,
  };
}

function makeDeps() {
  const rows: WatermarkPresetRow[] = [makePresetRow()];

  const repo: WatermarkRepository = {
    listByUser: vi.fn(async (userId) =>
      rows.filter((row) => row.user_id === userId),
    ),
    findByIdForUser: vi.fn(
      async (userId, id) =>
        rows.find((row) => row.user_id === userId && row.id === id) ?? null,
    ),
    insertPreset: vi.fn(async (input) => {
      if (input.is_default) {
        for (const r of rows) {
          if (r.user_id === input.user_id) r.is_default = false;
        }
      }
      const created: WatermarkPresetRow = {
        id: "cccc3333-3333-4333-8333-333333333333",
        created_at: "2026-11-29T10:05:00.000Z",
        updated_at: "2026-11-29T10:05:00.000Z",
        ...input,
      };
      rows.push(created);
      return created;
    }),
    updatePreset: vi.fn(async (userId, id, patch) => {
      const target = rows.find((r) => r.user_id === userId && r.id === id);
      if (!target) return null;
      if (patch.is_default === true) {
        for (const r of rows) {
          if (r.user_id === userId) r.is_default = false;
        }
      }
      if (patch.name !== undefined) target.name = patch.name;
      if (patch.is_default !== undefined) target.is_default = patch.is_default;
      return target;
    }),
    deletePreset: vi.fn(async (userId, id) => {
      const idx = rows.findIndex((r) => r.user_id === userId && r.id === id);
      if (idx === -1) return null;
      const [removed] = rows.splice(idx, 1);
      return removed ?? null;
    }),
  };

  const storage = {
    issueSignedUploadUrl: vi.fn(async ({ userId, extension }) => ({
      storageKey: `watermarks/${userId}/${OBJ_1}.${extension}`,
      uploadUrl: `https://r2.example.test/put/watermarks/${userId}/${OBJ_1}.${extension}`,
      expiresInSeconds: 600,
    })),
    issueSignedDownloadUrl: vi.fn(async ({ storageKey }) => ({
      url: `https://r2.example.test/get/${storageKey}?sig=abc`,
      expiresInSeconds: 600,
    })),
    headOwnedObject: vi.fn(async () => ({
      exists: true,
      contentLength: 45_000,
      contentType: "image/png",
    })),
    deleteOwnedObject: vi.fn(async () => undefined),
  } as unknown as StorageBrokerService;

  const usage = {
    used_bytes: 120_000,
    storage_quota_bytes: 262_144_000,
    preset_count: 1,
    max_presets: 20,
  };

  const quota = {
    getUsage: vi.fn(async () => usage),
    assertCanUploadPreset: vi.fn(async (_userId: string, bytes: number) => {
      if (bytes > 10 * 1024 * 1024) {
        throw new AppApiError("PAYLOAD_TOO_LARGE", "Max 10 MB", 413);
      }
      return usage;
    }),
  } as unknown as QuotaAndRetentionService;

  const service = new WatermarkPresetService(repo, storage, quota);
  return { service, repo, storage, quota, rows };
}

describe("WatermarkPresetService", () => {
  it("lists presets with signed preview URLs and usage metadata", async () => {
    const { service } = makeDeps();
    const res = await service.listPresets(USER_A);

    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.preview_url).toContain(
      `watermarks/${USER_A}/${OBJ_1}.png`,
    );
    expect(res.usage.preset_count).toBe(1);
  });

  it("issues presigned upload URL and rejects missing object on confirm", async () => {
    const { service, storage } = makeDeps();

    const presign = await service.presignPresetUpload(USER_A, {
      name: "WM Baru",
      mime_type: "image/webp",
      file_size_bytes: 45_000,
      width: 400,
      height: 150,
    });
    expect(presign.storage_key).toBe(`watermarks/${USER_A}/${OBJ_1}.webp`);
    expect(presign.upload_token).toBeTruthy();

    vi.mocked(storage.headOwnedObject).mockResolvedValueOnce(null);
    await expect(
      service.confirmPresetUpload(USER_A, {
        storage_key: `watermarks/${USER_A}/${OBJ_1}.webp`,
        name: "WM Baru",
        mime_type: "image/webp",
        file_size_bytes: 45_000,
        width: 400,
        height: 150,
      }),
    ).rejects.toMatchObject({ status: 400, code: "UPLOAD_NOT_FOUND" });
  });

  it("enforces user isolation on confirm, patch, and delete", async () => {
    const { service, storage } = makeDeps();

    await expect(
      service.confirmPresetUpload(USER_B, {
        storage_key: `watermarks/${USER_A}/${OBJ_1}.png`,
        name: "Steal Key",
        mime_type: "image/png",
        file_size_bytes: 45_000,
        width: 400,
        height: 150,
      }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      service.updatePreset(USER_B, PRESET_1, { name: "Hacked" }),
    ).rejects.toMatchObject({ status: 404 });

    const updated = await service.updatePreset(USER_A, PRESET_1, {
      name: "Logo Resmi",
      is_default: true,
    });
    expect(updated.item.name).toBe("Logo Resmi");
    expect(updated.item.is_default).toBe(true);

    const deleted = await service.deletePreset(USER_A, PRESET_1);
    expect(deleted.deleted_id).toBe(PRESET_1);
    expect(storage.deleteOwnedObject).toHaveBeenCalledWith(
      USER_A,
      "watermarks",
      `watermarks/${USER_A}/${OBJ_1}.png`,
    );
  });
});

