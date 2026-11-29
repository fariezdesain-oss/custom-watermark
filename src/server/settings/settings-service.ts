import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ImageExportFormat,
  PatchSettingsRequest,
  PositionPreset,
  Profile,
  QuotaUsage,
  ThemePreferenceValue,
  UserSettings,
  WatermarkMode,
} from "@/core/domain";
import { createSupabaseAdminClient, createSupabaseServerClient } from "../auth/supabase";
import { AppApiError } from "../http";
import { createQuotaService, type QuotaAndRetentionService } from "../quota";

export type SettingsPatchFields = Omit<PatchSettingsRequest, "display_name">;

export interface SettingsRepository {
  getProfile(userId: string): Promise<Profile>;
  getOrCreateSettings(userId: string): Promise<UserSettings>;
  presetBelongsToUser(userId: string, presetId: string): Promise<boolean>;
  updateProfileDisplayName(userId: string, displayName: string): Promise<Profile>;
  updateSettings(
    userId: string,
    patch: SettingsPatchFields,
  ): Promise<UserSettings>;
}

function mapProfileRow(raw: Record<string, unknown>): Profile {
  return {
    id: String(raw.id),
    email: String(raw.email ?? ""),
    display_name: raw.display_name ? String(raw.display_name) : null,
    avatar_url: raw.avatar_url ? String(raw.avatar_url) : null,
    storage_quota_bytes: Number(raw.storage_quota_bytes),
    max_presets: Number(raw.max_presets),
    created_at: String(raw.created_at),
    updated_at: String(raw.updated_at),
  };
}

function mapSettingsRow(raw: Record<string, unknown>): UserSettings {
  return {
    user_id: String(raw.user_id),
    theme: raw.theme as ThemePreferenceValue,
    auto_save_results: Boolean(raw.auto_save_results),
    default_watermark_id: raw.default_watermark_id
      ? String(raw.default_watermark_id)
      : null,
    default_mode: raw.default_mode as WatermarkMode,
    default_position_preset: raw.default_position_preset as PositionPreset,
    default_x_ratio: Number(raw.default_x_ratio),
    default_y_ratio: Number(raw.default_y_ratio),
    default_scale_percent: Number(raw.default_scale_percent),
    default_opacity: Number(raw.default_opacity),
    default_margin_percent: Number(raw.default_margin_percent),
    default_rotation_deg: Number(raw.default_rotation_deg),
    default_tile_spacing_percent: Number(raw.default_tile_spacing_percent),
    default_image_format: raw.default_image_format as ImageExportFormat,
    updated_at: String(raw.updated_at),
  };
}

/**
 * Supabase Postgres repository for profiles and per-user editor default settings.
 */
export class SupabaseSettingsRepository implements SettingsRepository {
  constructor(private readonly client: SupabaseClient) {}

  async getProfile(userId: string): Promise<Profile> {
    const { data, error } = await this.client
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (error || !data) {
      throw new AppApiError(
        "PROFILE_NOT_FOUND",
        error?.message || "Profil akun pengguna tidak ditemukan.",
        404,
      );
    }

    return mapProfileRow(data as Record<string, unknown>);
  }

  async getOrCreateSettings(userId: string): Promise<UserSettings> {
    const { data, error } = await this.client
      .from("user_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      throw new AppApiError(
        "SETTINGS_QUERY_FAILED",
        error.message || "Gagal memuat pengaturan akun.",
        500,
      );
    }

    if (data) {
      return mapSettingsRow(data as Record<string, unknown>);
    }

    const { data: inserted, error: insertError } = await this.client
      .from("user_settings")
      .upsert({ user_id: userId }, { onConflict: "user_id" })
      .select("*")
      .single();

    if (insertError || !inserted) {
      throw new AppApiError(
        "SETTINGS_INIT_FAILED",
        insertError?.message || "Gagal menyiapkan pengaturan default akun.",
        500,
      );
    }

    return mapSettingsRow(inserted as Record<string, unknown>);
  }

  async presetBelongsToUser(
    userId: string,
    presetId: string,
  ): Promise<boolean> {
    const { data, error } = await this.client
      .from("watermarks")
      .select("id")
      .eq("id", presetId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      return false;
    }
    return Boolean(data?.id);
  }

  async updateProfileDisplayName(
    userId: string,
    displayName: string,
  ): Promise<Profile> {
    const { data, error } = await this.client
      .from("profiles")
      .update({ display_name: displayName })
      .eq("id", userId)
      .select("*")
      .single();

    if (error || !data) {
      throw new AppApiError(
        "PROFILE_UPDATE_FAILED",
        error?.message || "Gagal memperbarui nama profil akun.",
        500,
      );
    }

    return mapProfileRow(data as Record<string, unknown>);
  }

  async updateSettings(
    userId: string,
    patch: SettingsPatchFields,
  ): Promise<UserSettings> {
    await this.getOrCreateSettings(userId);

    const hasPatchKeys = Object.keys(patch).length > 0;
    if (!hasPatchKeys) {
      return this.getOrCreateSettings(userId);
    }

    const { data, error } = await this.client
      .from("user_settings")
      .update(patch)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error || !data) {
      throw new AppApiError(
        "SETTINGS_UPDATE_FAILED",
        error?.message || "Gagal memperbarui pengaturan default watermark.",
        500,
      );
    }

    if (patch.default_watermark_id !== undefined) {
      await this.client
        .from("watermarks")
        .update({ is_default: false })
        .eq("user_id", userId)
        .eq("is_default", true);

      if (patch.default_watermark_id !== null) {
        await this.client
          .from("watermarks")
          .update({ is_default: true })
          .eq("user_id", userId)
          .eq("id", patch.default_watermark_id);
      }
    }

    return mapSettingsRow(data as Record<string, unknown>);
  }
}

export interface GetSettingsResponse {
  profile: Profile;
  settings: UserSettings;
  usage: QuotaUsage;
}

export interface PatchSettingsResponse {
  profile: Profile;
  settings: UserSettings;
}

/**
 * Coordinates profile, per-user default editor preferences, and preset ownership checks.
 */
export class UserSettingsService {
  constructor(
    private readonly repo: SettingsRepository,
    private readonly quota: QuotaAndRetentionService,
  ) {}

  async getAccountSettings(userId: string): Promise<GetSettingsResponse> {
    const [profile, settings, usage] = await Promise.all([
      this.repo.getProfile(userId),
      this.repo.getOrCreateSettings(userId),
      this.quota.getUsage(userId),
    ]);

    return { profile, settings, usage };
  }

  async updateAccountSettings(
    userId: string,
    payload: PatchSettingsRequest,
  ): Promise<PatchSettingsResponse> {
    if (
      payload.default_watermark_id !== undefined &&
      payload.default_watermark_id !== null
    ) {
      const owned = await this.repo.presetBelongsToUser(
        userId,
        payload.default_watermark_id,
      );
      if (!owned) {
        throw new AppApiError(
          "PRESET_NOT_FOUND",
          "Preset default yang dipilih tidak ditemukan di akun Anda.",
          404,
        );
      }
    }

    const { display_name, ...settingsPatch } = payload;

    const profile =
      display_name !== undefined
        ? await this.repo.updateProfileDisplayName(userId, display_name)
        : await this.repo.getProfile(userId);

    const settings = await this.repo.updateSettings(userId, settingsPatch);

    return { profile, settings };
  }
}

export async function createUserSettingsService(): Promise<UserSettingsService> {
  const dbClient =
    createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  if (!dbClient) {
    throw new AppApiError(
      "SERVICE_UNAVAILABLE",
      "Layanan Supabase belum dikonfigurasi pada server.",
      503,
    );
  }

  const quota = createQuotaService(dbClient);
  return new UserSettingsService(
    new SupabaseSettingsRepository(dbClient),
    quota,
  );
}

