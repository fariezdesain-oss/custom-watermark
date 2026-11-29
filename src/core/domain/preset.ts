import { z } from "zod";
import { MAX_WATERMARK_PRESET_BYTES } from "@/shared/constants";

export const WatermarkMimeTypeSchema = z.enum([
  "image/png",
  "image/jpeg",
  "image/webp",
]);
export type WatermarkMimeType = z.infer<typeof WatermarkMimeTypeSchema>;

export const WatermarkNameSchema = z
  .string()
  .trim()
  .min(1, "Nama preset tidak boleh kosong.")
  .max(80, "Nama preset maksimal 80 karakter.");

export const PresignWatermarkRequestSchema = z.object({
  name: WatermarkNameSchema,
  mime_type: WatermarkMimeTypeSchema,
  file_size_bytes: z
    .number()
    .int()
    .positive("Ukuran file harus lebih dari 0 byte.")
    .max(
      MAX_WATERMARK_PRESET_BYTES,
      "Ukuran preset watermark maksimal 10 MB."
    ),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export type PresignWatermarkRequest = z.infer<
  typeof PresignWatermarkRequestSchema
>;

export const ConfirmWatermarkRequestSchema = PresignWatermarkRequestSchema.extend({
  storage_key: z
    .string()
    .trim()
    .min(1)
    .regex(
      /^watermarks\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|webp)$/i,
      "Format storage_key preset tidak valid."
    ),
  set_as_default: z.boolean().optional(),
});

export type ConfirmWatermarkRequest = z.infer<
  typeof ConfirmWatermarkRequestSchema
>;

export const UpdateWatermarkRequestSchema = z
  .object({
    name: WatermarkNameSchema.optional(),
    is_default: z.boolean().optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.is_default !== undefined,
    { message: "Minimal satu kolom pembaruan harus diisi." }
  );

export type UpdateWatermarkRequest = z.infer<
  typeof UpdateWatermarkRequestSchema
>;

export const WatermarkPresetRowSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  name: WatermarkNameSchema,
  storage_key: z.string().min(1),
  mime_type: WatermarkMimeTypeSchema,
  file_size_bytes: z.number().int().positive().max(MAX_WATERMARK_PRESET_BYTES),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  is_default: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type WatermarkPresetRow = z.infer<typeof WatermarkPresetRowSchema>;

export const WatermarkPresetItemSchema = z.object({
  id: z.string().uuid(),
  name: WatermarkNameSchema,
  mime_type: WatermarkMimeTypeSchema,
  file_size_bytes: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  is_default: z.boolean(),
  preview_url: z.string().url(),
  created_at: z.string(),
});

export type WatermarkPresetItem = z.infer<typeof WatermarkPresetItemSchema>;
