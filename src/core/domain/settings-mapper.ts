import {
  MAX_PRESET_COUNT,
  USER_STORAGE_QUOTA_BYTES,
} from "@/core/constants";
import {
  DEFAULT_WATERMARK_CONFIG,
  exportImageFormatSchema,
  watermarkModeSchema,
  watermarkPositionPresetSchema,
  type WatermarkConfig,
} from "./watermark-config";

export type ThemePreference = "light" | "dark" | "system";

export interface ClientProfilePayload {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface ClientSettingsPayload {
  theme: ThemePreference;
  auto_save_results: boolean;
  default_watermark_id: string | null;
  default_mode: "single" | "tiling";
  default_position_preset: WatermarkConfig["positionPreset"];
  default_x_ratio: number;
  default_y_ratio: number;
  default_scale_percent: number;
  default_opacity: number;
  default_margin_percent: number;
  default_rotation_deg: number;
  default_tile_spacing_percent: number;
  default_image_format: "jpg" | "png" | "webp";
}

export interface ClientSettingsUsage {
  used_bytes: number;
  storage_quota_bytes: number;
  preset_count: number;
  max_presets: number;
}

export interface ClientSettingsSnapshot {
  profile: ClientProfilePayload;
  settings: ClientSettingsPayload;
  usage: ClientSettingsUsage;
}

export const DEFAULT_CLIENT_SETTINGS: ClientSettingsPayload = {
  theme: "system",
  auto_save_results: false,
  default_watermark_id: null,
  default_mode: DEFAULT_WATERMARK_CONFIG.mode,
  default_position_preset: DEFAULT_WATERMARK_CONFIG.positionPreset,
  default_x_ratio: 0.9,
  default_y_ratio: 0.9,
  default_scale_percent: 20,
  default_opacity: 75,
  default_margin_percent: 4,
  default_rotation_deg: 0,
  default_tile_spacing_percent: 25,
  default_image_format: "png",
};

export const DEFAULT_CLIENT_USAGE: ClientSettingsUsage = {
  used_bytes: 0,
  storage_quota_bytes: USER_STORAGE_QUOTA_BYTES,
  preset_count: 0,
  max_presets: MAX_PRESET_COUNT,
};

/**
 * Maps persisted account settings to editor `WatermarkConfig`.
 */
export function settingsToWatermarkConfig(
  settings: ClientSettingsPayload,
): WatermarkConfig {
  const mode = watermarkModeSchema.safeParse(settings.default_mode);
  const positionPreset = watermarkPositionPresetSchema.safeParse(
    settings.default_position_preset,
  );
  const imageFormat = exportImageFormatSchema.safeParse(
    settings.default_image_format,
  );

  return {
    mode: mode.success ? mode.data : DEFAULT_WATERMARK_CONFIG.mode,
    positionPreset: positionPreset.success
      ? positionPreset.data
      : DEFAULT_WATERMARK_CONFIG.positionPreset,
    xRatio: Math.min(1, Math.max(0, Number(settings.default_x_ratio) || 0.9)),
    yRatio: Math.min(1, Math.max(0, Number(settings.default_y_ratio) || 0.9)),
    scalePercent: Math.min(
      100,
      Math.max(5, Number(settings.default_scale_percent) || 20),
    ),
    opacity: Math.min(
      100,
      Math.max(0, Math.round(Number(settings.default_opacity) || 75)),
    ),
    marginPercent: Math.min(
      20,
      Math.max(0, Number(settings.default_margin_percent) || 4),
    ),
    rotationDeg: Math.min(
      180,
      Math.max(-180, Number(settings.default_rotation_deg) || 0),
    ),
    tileSpacingPercent: Math.min(
      100,
      Math.max(5, Number(settings.default_tile_spacing_percent) || 25),
    ),
    imageFormat: imageFormat.success
      ? imageFormat.data
      : DEFAULT_WATERMARK_CONFIG.imageFormat,
    jpegQuality: DEFAULT_WATERMARK_CONFIG.jpegQuality,
  };
}
