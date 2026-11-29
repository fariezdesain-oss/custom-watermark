import { describe, expect, it, vi } from "vitest";
import type { Profile, UserSettings } from "@/core/domain";
import type { QuotaAndRetentionService } from "../quota";
import {
  UserSettingsService,
  type SettingsRepository,
} from "./settings-service";

const USER_A = "11111111-1111-4111-8111-111111111111";
const PRESET_OWN = "aaaa1111-1111-4111-8111-111111111111";
const PRESET_FOREIGN = "bbbb2222-2222-4222-8222-222222222222";

function makeFixture() {
  const profile: Profile = {
    id: USER_A,
    email: "budi@example.com",
    display_name: "Budi",
    avatar_url: null,
    storage_quota_bytes: 262_144_000,
    max_presets: 20,
    created_at: "2026-11-01T00:00:00.000Z",
    updated_at: "2026-11-01T00:00:00.000Z",
  };

  const settings: UserSettings = {
    user_id: USER_A,
    theme: "light",
    auto_save_results: false,
    default_watermark_id: PRESET_OWN,
    default_mode: "single",
    default_position_preset: "bottom-right",
    default_x_ratio: 0.85,
    default_y_ratio: 0.85,
    default_scale_percent: 20,
    default_opacity: 80,
    default_margin_percent: 4,
    default_rotation_deg: 0,
    default_tile_spacing_percent: 25,
    default_image_format: "png",
    updated_at: "2026-11-01T00:00:00.000Z",
  };

  const repo: SettingsRepository = {
    getProfile: vi.fn(async () => ({ ...profile })),
    getOrCreateSettings: vi.fn(async () => ({ ...settings })),
    presetBelongsToUser: vi.fn(
      async (userId, presetId) => userId === USER_A && presetId === PRESET_OWN,
    ),
    updateProfileDisplayName: vi.fn(async (_userId, displayName) => {
      profile.display_name = displayName;
      return { ...profile };
    }),
    updateSettings: vi.fn(async (_userId, patch) => {
      Object.assign(settings, patch);
      return { ...settings };
    }),
  };

  const quota = {
    getUsage: vi.fn(async () => ({
      used_bytes: 1_500_000,
      storage_quota_bytes: 262_144_000,
      preset_count: 2,
      max_presets: 20,
    })),
  } as unknown as QuotaAndRetentionService;

  return {
    service: new UserSettingsService(repo, quota),
    repo,
    quota,
  };
}

describe("UserSettingsService", () => {
  it("returns profile, settings, and quota usage on getAccountSettings", async () => {
    const { service } = makeFixture();
    const res = await service.getAccountSettings(USER_A);

    expect(res.profile.email).toBe("budi@example.com");
    expect(res.settings.default_image_format).toBe("png");
    expect(res.usage.preset_count).toBe(2);
  });

  it("updates display_name and default watermark settings and rejects foreign default_watermark_id with 404", async () => {
    const { service } = makeFixture();

    await expect(
      service.updateAccountSettings(USER_A, {
        default_watermark_id: PRESET_FOREIGN,
      }),
    ).rejects.toMatchObject({ status: 404, code: "PRESET_NOT_FOUND" });

    const updated = await service.updateAccountSettings(USER_A, {
      display_name: "Budi Studio",
      theme: "dark",
      auto_save_results: true,
      default_mode: "tiling",
      default_opacity: 65,
      default_image_format: "webp",
    });

    expect(updated.profile.display_name).toBe("Budi Studio");
    expect(updated.settings.theme).toBe("dark");
    expect(updated.settings.auto_save_results).toBe(true);
    expect(updated.settings.default_mode).toBe("tiling");
    expect(updated.settings.default_image_format).toBe("webp");
  });
});

