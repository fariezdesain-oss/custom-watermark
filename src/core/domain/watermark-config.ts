import { z } from "zod";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_PRESET_FILE_BYTES,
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

export const watermarkModeSchema = z.enum(["single", "tiling"]);
export type WatermarkMode = z.infer<typeof watermarkModeSchema>;

export const watermarkProtectionLevelSchema = z.enum([
  "standard",
  "anti-ai",
  "max",
]);
export type WatermarkProtectionLevel = z.infer<
  typeof watermarkProtectionLevelSchema
>;

export const videoMotionModeSchema = z.enum(["static", "floating", "zone-hop"]);
export type VideoMotionMode = z.infer<typeof videoMotionModeSchema>;

export const watermarkPositionPresetSchema = z.enum([
  "top-left",
  "top-center",
  "top-right",
  "middle-left",
  "center",
  "middle-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
  "custom",
]);
export type WatermarkPositionPreset = z.infer<
  typeof watermarkPositionPresetSchema
>;

export const exportImageFormatSchema = z.enum(["jpg", "png", "webp"]);
export type ExportImageFormat = z.infer<typeof exportImageFormatSchema>;

export const watermarkConfigSchema = z.object({
  mode: watermarkModeSchema.default("single"),
  positionPreset: watermarkPositionPresetSchema.default("bottom-right"),
  xRatio: z.number().min(0).max(1).default(0.9),
  yRatio: z.number().min(0).max(1).default(0.9),
  scalePercent: z.number().min(WATERMARK_SCALE_MIN).max(WATERMARK_SCALE_MAX).default(22),
  opacity: z.number().min(WATERMARK_OPACITY_MIN).max(WATERMARK_OPACITY_MAX).default(78),
  marginPercent: z.number().min(WATERMARK_MARGIN_MIN).max(WATERMARK_MARGIN_MAX).default(4),
  rotationDeg: z.number().min(WATERMARK_ROTATION_MIN).max(WATERMARK_ROTATION_MAX).default(0),
  tileSpacingPercent: z
    .number()
    .min(WATERMARK_TILE_SPACING_MIN)
    .max(WATERMARK_TILE_SPACING_MAX)
    .default(24),
  imageFormat: exportImageFormatSchema.default("png"),
  jpegQuality: z.number().min(0.1).max(1).default(0.92),
  protectionLevel: watermarkProtectionLevelSchema.default("standard"),
  videoMotionMode: videoMotionModeSchema.default("static"),
  forensicEnabled: z.boolean().default(false),
  forensicOwnerTag: z.string().max(16).default(""),
  forensicResizeResistant: z.boolean().default(false),
});

export type WatermarkConfig = z.infer<typeof watermarkConfigSchema>;

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig =
  watermarkConfigSchema.parse({});

export function parseWatermarkConfig(input: unknown): WatermarkConfig {
  return watermarkConfigSchema.parse(input ?? {});
}

export function formatToMimeType(format: ExportImageFormat): string {
  switch (format) {
    case "jpg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "png":
    default:
      return "image/png";
  }
}

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates a source image file before client-side processing (<= 100 MB, JPG/PNG/WebP).
 */
export function validateSourceImageFile(file: {
  type: string;
  size: number;
}): FileValidationResult {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
    )
  ) {
    return {
      valid: false,
      error: "Format gambar harus JPG, PNG, atau WebP.",
    };
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      valid: false,
      error: "Ukuran gambar sumber maksimal 100 MB.",
    };
  }
  return { valid: true };
}

/**
 * Validates a custom watermark file (<= 10 MB, PNG/JPG/WebP).
 */
export function validateWatermarkImageFile(file: {
  type: string;
  size: number;
}): FileValidationResult {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
    )
  ) {
    return {
      valid: false,
      error: "File watermark harus berformat PNG transparan, JPG, atau WebP.",
    };
  }
  if (file.size <= 0 || file.size > MAX_PRESET_FILE_BYTES) {
    return {
      valid: false,
      error: "Ukuran file watermark maksimal 10 MB.",
    };
  }
  return { valid: true };
}

/**
 * Parses an optional URL-encoded JSON `config` query parameter into a validated `WatermarkConfig`.
 */
export function parseWatermarkConfigParam(
  raw?: string | null,
): WatermarkConfig | undefined {
  if (!raw) return undefined;
  try {
    const decoded = raw.toLowerCase().startsWith("%7b")
      ? decodeURIComponent(raw)
      : raw;
    const json = JSON.parse(decoded) as unknown;
    const parsed = watermarkConfigSchema.safeParse(json);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
