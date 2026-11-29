import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_USER_STORAGE_QUOTA_BYTES,
  MAX_PRESETS_PER_USER,
} from "@/shared/constants";
import { AppApiError } from "./http";
import { QuotaAndRetentionService, type QuotaRepository } from "./quota";
import { assertUserOwnedStorageKey } from "./storage";
import { WatermarkPresetService, type WatermarkRepository } from "./watermarks";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const OBJECT_UUID = "33333333-3333-4333-8333-333333333333";

describe("T-030 Security Isolation & Quota Enforcement Matrix", () => {
  it("blocks cross-user storage paths and traversal payloads with 403", () => {
    const vectors = [
      `watermarks/${USER_B}/${OBJECT_UUID}.png`,
      `results/${USER_B}/${OBJECT_UUID}.mp4`,
      `thumbnails/${USER_B}/${OBJECT_UUID}.webp`,
      `watermarks/${USER_A}/../${USER_B}/${OBJECT_UUID}.png`,
      `watermarks/${USER_A}/%2e%2e/${OBJECT_UUID}.png`,
      `results/${USER_A}/${OBJECT_UUID}.png?X-Amz-Signature=spoof`,
    ];

    for (const key of vectors) {
      const folder = key.startsWith("results")
        ? "results"
        : key.startsWith("thumbnails")
          ? "thumbnails"
          : "watermarks";
      expect(() => assertUserOwnedStorageKey(USER_A, folder, key)).toThrowError(
        AppApiError,
      );
    }
  });

  it("ignores/blocks spoofed cross-user ownership in preset confirmation and update", async () => {
    const repo = {
      listByUser: vi.fn(async () => []),
      findByIdForUser: vi.fn(async () => null),
      insertPreset: vi.fn(),
      updatePreset: vi.fn(async () => null),
      deletePreset: vi.fn(async () => null),
    } as unknown as WatermarkRepository;

    const quotaRepo: QuotaRepository = {
      getQuotaSnapshot: vi.fn(async () => ({
        used_bytes: DEFAULT_USER_STORAGE_QUOTA_BYTES,
        storage_quota_bytes: DEFAULT_USER_STORAGE_QUOTA_BYTES,
        preset_count: MAX_PRESETS_PER_USER,
        max_presets: MAX_PRESETS_PER_USER,
      })),
      listExpiredResults: vi.fn(async () => []),
      markResultsExpired: vi.fn(async () => undefined),
    };

    const quota = new QuotaAndRetentionService(quotaRepo);
    const service = new WatermarkPresetService(
      repo,
      {} as never,
      quota,
    );

    // User A attempts confirming User B's storage key -> 403
    await expect(
      service.confirmPresetUpload(USER_A, {
        storage_key: `watermarks/${USER_B}/${OBJECT_UUID}.png`,
        name: "Spoof",
        mime_type: "image/png",
        file_size_bytes: 1024,
        width: 100,
        height: 100,
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_STORAGE_KEY" });

    // User A updating User B's preset -> 404
    await expect(
      service.updatePreset(USER_A, OBJECT_UUID, { name: "Takeover" }),
    ).rejects.toMatchObject({ status: 404, code: "PRESET_NOT_FOUND" });

    // 250 MB quota & 20 preset cap enforcement
    await expect(quota.assertCanUploadPreset(USER_A, 1024)).rejects.toMatchObject({
      status: 409,
      code: "PRESET_LIMIT_EXCEEDED",
    });
    await expect(quota.assertCanSaveResult(USER_A, 1024, 0)).rejects.toMatchObject({
      status: 409,
      code: "STORAGE_QUOTA_EXCEEDED",
    });
  });
});

