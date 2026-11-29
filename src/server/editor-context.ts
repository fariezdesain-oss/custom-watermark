import type { EditorPresetSummary } from "@/components/editor/WatermarkControlsPanel";
import {
  DEFAULT_WATERMARK_CONFIG,
  type ImageExportFormat,
  type WatermarkConfig,
} from "@/core/domain";
import { getOptionalAuthenticatedUser } from "@/server/auth";
import { createUserSettingsService } from "@/server/settings";
import { createWatermarkPresetService } from "@/server/watermarks";

export interface EditorInitialContext {
  isAuthenticated: boolean;
  isGuestMode: boolean;
  initialConfig: WatermarkConfig;
  initialFormat: ImageExportFormat;
  initialAutoSave: boolean;
  initialPresets: EditorPresetSummary[];
  initialPresetId?: string;
}

/**
 * Shared Server Component loader for both `/editor` and `/editor/video`,
 * preloading user presets and default watermark settings safely.
 */
export async function loadEditorInitialContext(search: {
  guest?: string;
  preset?: string;
}): Promise<EditorInitialContext> {
  const user = await getOptionalAuthenticatedUser();
  const isAuthenticated = Boolean(user);
  const isGuestMode = search.guest === "1";

  let initialPresets: EditorPresetSummary[] = [];
  let initialConfig: WatermarkConfig = DEFAULT_WATERMARK_CONFIG;
  let initialFormat: ImageExportFormat = "png";
  let initialAutoSave = false;
  let initialPresetId = search.preset;

  if (user && !isGuestMode) {
    const [presetsResult, settingsResult] = await Promise.allSettled([
      createWatermarkPresetService().then((svc) => svc.listPresets(user.id)),
      createUserSettingsService().then((svc) => svc.getAccountSettings(user.id)),
    ]);

    if (presetsResult.status === "fulfilled") {
      initialPresets = presetsResult.value.items.map((item) => ({
        id: item.id,
        name: item.name,
        is_default: item.is_default,
        preview_url: item.preview_url,
      }));
    }

    if (settingsResult.status === "fulfilled") {
      const s = settingsResult.value.settings;
      initialConfig = {
        mode: s.default_mode,
        positionPreset: s.default_position_preset,
        xRatio: s.default_x_ratio,
        yRatio: s.default_y_ratio,
        scalePercent: s.default_scale_percent,
        opacity: s.default_opacity,
        marginPercent: s.default_margin_percent,
        rotationDeg: s.default_rotation_deg,
        tileSpacingPercent: s.default_tile_spacing_percent,
      };
      initialFormat = s.default_image_format;
      initialAutoSave = s.auto_save_results;
      if (!initialPresetId && s.default_watermark_id) {
        initialPresetId = s.default_watermark_id;
      }
    }
  }

  return {
    isAuthenticated,
    isGuestMode,
    initialConfig,
    initialFormat,
    initialAutoSave,
    initialPresets,
    initialPresetId,
  };
}

