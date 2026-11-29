import { z } from "zod";
import { MAX_SAVED_RESULT_BYTES } from "@/shared/constants";
import { WatermarkConfigSchema } from "./watermark-config";

export const ResultMediaTypeSchema = z.enum(["image", "video"]);
export type ResultMediaType = z.infer<typeof ResultMediaTypeSchema>;

export const ResultOutputFormatSchema = z.enum(["jpg", "png", "webp", "mp4"]);
export type ResultOutputFormat = z.infer<typeof ResultOutputFormatSchema>;

export const ResultMimeTypeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
]);
export type ResultMimeType = z.infer<typeof ResultMimeTypeSchema>;

export const ResultStatusSchema = z.enum([
  "pending_upload",
  "ready",
  "expired",
  "deleted",
]);
export type ResultStatus = z.infer<typeof ResultStatusSchema>;

const FORMAT_TO_MIME: Record<ResultOutputFormat, ResultMimeType> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
};

export const PresignResultRequestSchema = z
  .object({
    media_type: ResultMediaTypeSchema,
    original_filename: z
      .string()
      .trim()
      .min(1, "Nama file asli wajib diisi.")
      .max(255, "Nama file asli maksimal 255 karakter."),
    output_format: ResultOutputFormatSchema,
    mime_type: ResultMimeTypeSchema,
    file_size_bytes: z
      .number()
      .int()
      .positive("Ukuran file hasil harus lebih dari 0 byte.")
      .max(MAX_SAVED_RESULT_BYTES, "Ukuran file simpan maksimal 100 MB."),
    thumbnail_size_bytes: z
      .number()
      .int()
      .min(0)
      .max(2 * 1024 * 1024, "Ukuran thumbnail maksimal 2 MB."),
    width: z.number().int().positive().nullable().optional(),
    height: z.number().int().positive().nullable().optional(),
    duration_seconds: z.number().min(0).nullable().optional(),
    watermark_id: z.string().uuid().nullable().optional(),
    config_snapshot: WatermarkConfigSchema,
  })
  .superRefine((data, ctx) => {
    if (data.media_type === "video" && data.output_format !== "mp4") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["output_format"],
        message: "Media video hanya mendukung format output MP4.",
      });
    }
    if (data.media_type === "image" && data.output_format === "mp4") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["output_format"],
        message: "Media gambar tidak mendukung format MP4.",
      });
    }
    if (FORMAT_TO_MIME[data.output_format] !== data.mime_type) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mime_type"],
        message: "MIME type tidak cocok dengan output_format.",
      });
    }
  });

export type PresignResultRequest = z.infer<typeof PresignResultRequestSchema>;

export const ConfirmResultRequestSchema = z.object({
  result_id: z.string().uuid("result_id tidak valid."),
});

export type ConfirmResultRequest = z.infer<typeof ConfirmResultRequestSchema>;

export const ResultListQuerySchema = z.object({
  media_type: ResultMediaTypeSchema.optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ResultListQuery = z.infer<typeof ResultListQuerySchema>;

export const ResultRowSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  watermark_id: z.string().uuid().nullable(),
  media_type: ResultMediaTypeSchema,
  original_filename: z.string().min(1).max(255),
  output_format: ResultOutputFormatSchema,
  mime_type: ResultMimeTypeSchema,
  storage_key: z.string().min(1),
  thumbnail_storage_key: z.string().nullable(),
  file_size_bytes: z.number().int().positive(),
  thumbnail_size_bytes: z.number().int().min(0),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  duration_seconds: z.number().min(0).nullable(),
  config_snapshot: WatermarkConfigSchema,
  status: ResultStatusSchema,
  created_at: z.string(),
  expires_at: z.string(),
});

export type ResultRow = z.infer<typeof ResultRowSchema>;

export const ResultHistoryItemSchema = z.object({
  id: z.string().uuid(),
  media_type: ResultMediaTypeSchema,
  original_filename: z.string(),
  output_format: ResultOutputFormatSchema,
  file_size_bytes: z.number().int().positive(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  duration_seconds: z.number().min(0).nullable(),
  config_snapshot: WatermarkConfigSchema,
  thumbnail_url: z.string().url().nullable(),
  created_at: z.string(),
  expires_at: z.string(),
  days_remaining: z.number().int().min(0),
});

export type ResultHistoryItem = z.infer<typeof ResultHistoryItemSchema>;
