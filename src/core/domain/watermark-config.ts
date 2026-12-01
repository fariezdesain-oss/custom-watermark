import { z } from "zod";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_PRESET_FILE_BYTES,
} from "@/core/constants";

export const watermarkModeSchema = z.enum(["single", "tiling"]);
export type WatermarkMode = z.infer<typeof watermarkModeSchema>;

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
  scalePercent: z.number().min(5).max(100).default(22),
  opacity: z.number().min(0).max(100).default(78),
  marginPercent: z.number().min(0).max(20).default(4),
  rotationDeg: z.number().min(-180).max(180).default(0),
  tileSpacingPercent: z.number().min(5).max(100).default(24),
  imageFormat: exportImageFormatSchema.default("png"),
  jpegQuality: z.number().min(0.1).max(1).default(0.92),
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
