"use client";

import type {
  ImageExportFormat,
  ThemePreferenceValue,
  UserSettings,
  WatermarkConfig,
} from "@/core/domain";
import { readApiErrorMessage } from "./auth-client";

export function userSettingsToEditorDefaults(settings: UserSettings): {
  config: WatermarkConfig;
  imageFormat: ImageExportFormat;
  autoSaveResults: boolean;
  theme: ThemePreferenceValue;
} {
  return {
    config: {
      mode: settings.default_mode,
      positionPreset: settings.default_position_preset,
      xRatio: settings.default_x_ratio,
      yRatio: settings.default_y_ratio,
      scalePercent: settings.default_scale_percent,
      opacity: settings.default_opacity,
      marginPercent: settings.default_margin_percent,
      rotationDeg: settings.default_rotation_deg,
      tileSpacingPercent: settings.default_tile_spacing_percent,
    },
    imageFormat: settings.default_image_format,
    autoSaveResults: settings.auto_save_results,
    theme: settings.theme,
  };
}

export async function saveEditorConfigAsDefault(params: {
  config: WatermarkConfig;
  imageFormat?: ImageExportFormat;
  watermarkId?: string | null;
}): Promise<void> {
  const response = await fetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      default_mode: params.config.mode,
      default_position_preset: params.config.positionPreset,
      default_x_ratio: params.config.xRatio,
      default_y_ratio: params.config.yRatio,
      default_scale_percent: params.config.scalePercent,
      default_opacity: Math.round(params.config.opacity),
      default_margin_percent: params.config.marginPercent,
      default_rotation_deg: params.config.rotationDeg,
      default_tile_spacing_percent: params.config.tileSpacingPercent,
      ...(params.imageFormat
        ? { default_image_format: params.imageFormat }
        : {}),
      ...(params.watermarkId
        ? { default_watermark_id: params.watermarkId }
        : {}),
    }),
  });

  if (!response.ok) {
    const msg = await readApiErrorMessage(
      response,
      "Gagal menyimpan pengaturan default watermark.",
    );
    throw new Error(msg);
  }
}

