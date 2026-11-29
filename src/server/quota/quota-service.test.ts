import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_USER_STORAGE_QUOTA_BYTES,
  MAX_PRESETS_PER_USER,
  MAX_SAVED_RESULT_BYTES,
  MAX_WATERMARK_PRESET_BYTES,
} from "@/shared/constants";
import { AppApiError } from "../http";
import {
  QuotaAndRetentionService,
  type ExpiredResultRecord,
  type QuotaRepository,
  type UserQuotaSnapshot,
} from "./quota-service";

const USER_ID = "11111111-1111-4111-8111-111111111111";

function createMockRepo(
  overrides: Partial<UserQuotaSnapshot> = {},
  expiredRows: ExpiredResultRecord[] = [],
) {
  const snapshot: UserQuotaSnapshot = {
    used_bytes: 0,
    storage_quota_bytes: DEFAULT_USER_STORAGE_QUOTA_BYTES,
    preset_count: 0,
    max_presets: MAX_PRESETS_PER_USER,
    ...overrides,
  };

  const listExpiredResults = vi.fn(async () => expiredRows);
  const markResultsExpired = vi.fn(async () => undefined);
  const getQuotaSnapshot = vi.fn(async () => snapshot);

  const repo: QuotaRepository = {
    getQuotaSnapshot,
    listExpiredResults,
    markResultsExpired,
  };

  return {
    repo,
    spies: { getQuotaSnapshot, listExpiredResults, markResultsExpired },
  };
}

describe("QuotaAndRetentionService", () => {
  it("allows preset upload within size, count, and quota limits", async () => {
    const { repo } = createMockRepo({
      used_bytes: 1024,
      preset_count: 3,
    });
    const service = new QuotaAndRetentionService(repo);

    const usage = await service.assertCanUploadPreset(USER_ID, 256_000);
    expect(usage.preset_count).toBe(3);
    expect(usage.storage_quota_bytes).toBe(DEFAULT_USER_STORAGE_QUOTA_BYTES);
  });

  it("rejects preset exceeding 10 MB with 413 PAYLOAD_TOO_LARGE", async () => {
    const { repo } = createMockRepo();
    const service = new QuotaAndRetentionService(repo);

    await expect(
      service.assertCanUploadPreset(USER_ID, MAX_WATERMARK_PRESET_BYTES + 1),
    ).rejects.toMatchObject({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
    } satisfies Partial<AppApiError>);
  });

  it("rejects preset when user already reached max_presets (20) with 409", async () => {
    const { repo } = createMockRepo({
      preset_count: MAX_PRESETS_PER_USER,
    });
    const service = new QuotaAndRetentionService(repo);

    await expect(
      service.assertCanUploadPreset(USER_ID, 5000),
    ).rejects.toMatchObject({
      status: 409,
      code: "PRESET_LIMIT_EXCEEDED",
    });
  });

  it("rejects saved result exceeding 100 MB or remaining quota", async () => {
    const { repo } = createMockRepo({
      used_bytes: DEFAULT_USER_STORAGE_QUOTA_BYTES - 1024,
    });
    const service = new QuotaAndRetentionService(repo);

    await expect(
      service.assertCanSaveResult(USER_ID, MAX_SAVED_RESULT_BYTES + 1, 0),
    ).rejects.toMatchObject({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
    });

    await expect(
      service.assertCanSaveResult(USER_ID, 2000, 500),
    ).rejects.toMatchObject({
      status: 409,
      code: "STORAGE_QUOTA_EXCEEDED",
    });
  });

  it("cleans up expired results from object storage and marks DB rows expired", async () => {
    const expired: ExpiredResultRecord[] = [
      {
        id: "aaaa1111-1111-4111-8111-111111111111",
        user_id: USER_ID,
        storage_key: `results/${USER_ID}/aaaa1111-1111-4111-8111-111111111111.png`,
        thumbnail_storage_key: `thumbnails/${USER_ID}/aaaa1111-1111-4111-8111-111111111111.webp`,
        file_size_bytes: 500_000,
        thumbnail_size_bytes: 12_000,
      },
      {
        id: "bbbb2222-2222-4222-8222-222222222222",
        user_id: USER_ID,
        storage_key: `results/${USER_ID}/bbbb2222-2222-4222-8222-222222222222.mp4`,
        thumbnail_storage_key: null,
        file_size_bytes: 1_500_000,
        thumbnail_size_bytes: 0,
      },
    ];

    const { repo, spies } = createMockRepo({}, expired);
    const deleteObjectByKey = vi.fn(async () => undefined);
    const service = new QuotaAndRetentionService(repo);

    const summary = await service.cleanupExpiredResults({
      deleteObjectByKey,
      now: new Date("2026-12-31T00:00:00.000Z"),
    });

    const [firstExpired, secondExpired] = expired;
    if (!firstExpired || !secondExpired) {
      throw new Error("Expected two expired fixtures");
    }

    expect(deleteObjectByKey).toHaveBeenCalledTimes(3);
    expect(deleteObjectByKey).toHaveBeenCalledWith(firstExpired.storage_key);
    expect(deleteObjectByKey).toHaveBeenCalledWith(
      firstExpired.thumbnail_storage_key,
    );
    expect(deleteObjectByKey).toHaveBeenCalledWith(secondExpired.storage_key);
    expect(spies.markResultsExpired).toHaveBeenCalledWith([
      firstExpired.id,
      secondExpired.id,
    ]);
    expect(summary).toEqual({
      cleaned_count: 2,
      freed_bytes: 2_012_000,
    });
  });
});
