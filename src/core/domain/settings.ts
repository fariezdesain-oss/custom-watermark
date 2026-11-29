import { z } from "zod";
import {
  PositionPresetSchema,
  WatermarkModeSchema,
} from "./watermark-config";

export const ThemePreferenceSchema = z.enum(["light", "dark", "system"]);
export type ThemePreferenceValue = z.infer<typeof ThemePreferenceSchema>;

export const ImageExportFormatSchema = z.enum(["jpg", "png", "webp"]);
export type ImageExportFormat = z.infer<typeof ImageExportFormatSchema>;

export const ProfileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  display_name: z.string().max(120).nullable(),
  avatar_url: z.string().url().nullable(),
  storage_quota_bytes: z.number().int().positive(),
  max_presets: z.number().int().positive(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type Profile = z.infer<typeof ProfileSchema>;

export const UserSettingsSchema = z.object({
  user_id: z.string().uuid(),
  theme: ThemePreferenceSchema,
  auto_save_results: z.boolean(),
  default_watermark_id: z.string().uuid().nullable(),
  default_mode: WatermarkModeSchema,
  default_position_preset: PositionPresetSchema,
  default_x_ratio: z.number().min(0).max(1),
  default_y_ratio: z.number().min(0).max(1),
  default_scale_percent: z.number().min(5).max(100),
  default_opacity: z.number().int().min(0).max(100),
  default_margin_percent: z.number().min(0).max(20),
  default_rotation_deg: z.number().min(-180).max(180),
  default_tile_spacing_percent: z.number().min(5).max(100),
  default_image_format: ImageExportFormatSchema,
  updated_at: z.string(),
});

export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const PatchSettingsRequestSchema = z.object({
  display_name: z.string().trim().min(1).max(120).optional(),
  theme: ThemePreferenceSchema.optional(),
  auto_save_results: z.boolean().optional(),
  default_watermark_id: z.string().uuid().nullable().optional(),
  default_mode: WatermarkModeSchema.optional(),
  default_position_preset: PositionPresetSchema.optional(),
  default_x_ratio: z.number().min(0).max(1).optional(),
  default_y_ratio: z.number().min(0).max(1).optional(),
  default_scale_percent: z.number().min(5).max(100).optional(),
  default_opacity: z.number().int().min(0).max(100).optional(),
  default_margin_percent: z.number().min(0).max(20).optional(),
  default_rotation_deg: z.number().min(-180).max(180).optional(),
  default_tile_spacing_percent: z.number().min(5).max(100).optional(),
  default_image_format: ImageExportFormatSchema.optional(),
});

export type PatchSettingsRequest = z.infer<typeof PatchSettingsRequestSchema>;

export const QuotaUsageSchema = z.object({
  used_bytes: z.number().int().min(0),
  storage_quota_bytes: z.number().int().positive(),
  preset_count: z.number().int().min(0),
  max_presets: z.number().int().positive(),
});

export type QuotaUsage = z.infer<typeof QuotaUsageSchema>;

export const ApiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
  }),
});

export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;
