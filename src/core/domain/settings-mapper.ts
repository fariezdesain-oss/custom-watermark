import {
  MAX_PRESET_COUNT,
  USER_STORAGE_QUOTA_BYTES,
  WATERMARK_MARGIN_MAX,
  WATERMARK_MARGIN_MIN,
  WATERMARK_OPACITY_MAX,
  WATERMARK_OPACITY_MIN,
  WATERMARK_ROTATION_MAX,
  WATERMARK_ROTATION_MIN,
  WATERMARK_SCALE_MAX,
  WATERMARK_SCALE_MIN,
  WATERMARK_TILE_SPACING_MAX,
  WATERMARK_TILE_SPACING_MIN,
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
  default_x_ratio: DEFAULT_WATERMARK_CONFIG.xRatio,
  default_y_ratio: DEFAULT_WATERMARK_CONFIG.yRatio,
  default_scale_percent: DEFAULT_WATERMARK_CONFIG.scalePercent,
  default_opacity: DEFAULT_WATERMARK_CONFIG.opacity,
  default_margin_percent: DEFAULT_WATERMARK_CONFIG.marginPercent,
  default_rotation_deg: DEFAULT_WATERMARK_CONFIG.rotationDeg,
  default_tile_spacing_percent: DEFAULT_WATERMARK_CONFIG.tileSpacingPercent,
  default_image_format: DEFAULT_WATERMARK_CONFIG.imageFormat,
};

export const DEFAULT_CLIENT_USAGE: ClientSettingsUsage = {
  used_bytes: 0,
  storage_quota_bytes: USER_STORAGE_QUOTA_BYTES,
  preset_count: 0,
  max_presets: MAX_PRESET_COUNT,
};

function toFiniteNumber(value: unknown, fallback: number): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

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
    xRatio: Math.min(
      1,
      Math.max(
        0,
        toFiniteNumber(settings.default_x_ratio, DEFAULT_WATERMARK_CONFIG.xRatio),
      ),
    ),
    yRatio: Math.min(
      1,
      Math.max(
        0,
        toFiniteNumber(settings.default_y_ratio, DEFAULT_WATERMARK_CONFIG.yRatio),
      ),
    ),
    scalePercent: Math.min(
      WATERMARK_SCALE_MAX,
      Math.max(
        WATERMARK_SCALE_MIN,
        toFiniteNumber(
          settings.default_scale_percent,
          DEFAULT_WATERMARK_CONFIG.scalePercent,
        ),
      ),
    ),
    opacity: Math.min(
      WATERMARK_OPACITY_MAX,
      Math.max(
        WATERMARK_OPACITY_MIN,
        Math.round(
          toFiniteNumber(
            settings.default_opacity,
            DEFAULT_WATERMARK_CONFIG.opacity,
          ),
        ),
      ),
    ),
    marginPercent: Math.min(
      WATERMARK_MARGIN_MAX,
      Math.max(
        WATERMARK_MARGIN_MIN,
        toFiniteNumber(
          settings.default_margin_percent,
          DEFAULT_WATERMARK_CONFIG.marginPercent,
        ),
      ),
    ),
    rotationDeg: Math.min(
      WATERMARK_ROTATION_MAX,
      Math.max(
        WATERMARK_ROTATION_MIN,
        toFiniteNumber(
          settings.default_rotation_deg,
          DEFAULT_WATERMARK_CONFIG.rotationDeg,
        ),
      ),
    ),
    tileSpacingPercent: Math.min(
      WATERMARK_TILE_SPACING_MAX,
      Math.max(
        WATERMARK_TILE_SPACING_MIN,
        toFiniteNumber(
          settings.default_tile_spacing_percent,
          DEFAULT_WATERMARK_CONFIG.tileSpacingPercent,
        ),
      ),
    ),
    imageFormat: imageFormat.success
      ? imageFormat.data
      : DEFAULT_WATERMARK_CONFIG.imageFormat,
    jpegQuality: DEFAULT_WATERMARK_CONFIG.jpegQuality,
    protectionLevel: DEFAULT_WATERMARK_CONFIG.protectionLevel,
    videoMotionMode: DEFAULT_WATERMARK_CONFIG.videoMotionMode,
    forensicEnabled: DEFAULT_WATERMARK_CONFIG.forensicEnabled,
    forensicOwnerTag: DEFAULT_WATERMARK_CONFIG.forensicOwnerTag,
    forensicResizeResistant: DEFAULT_WATERMARK_CONFIG.forensicResizeResistant,
  };
}
