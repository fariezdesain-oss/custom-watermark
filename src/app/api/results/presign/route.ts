import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ResultMediaTypeSchema,
  ResultMimeTypeSchema,
  ResultOutputFormatSchema,
  WatermarkConfigSchema,
} from "@/core/domain";
import { requireAuthenticatedUser } from "@/server/auth";
import { AppApiError, handleRouteError, parseJsonBody } from "@/server/http";
import { createResultHistoryService } from "@/server/results";
import { MAX_SAVED_RESULT_BYTES } from "@/shared/constants";

export const dynamic = "force-dynamic";

const RawPresignResultSchema = z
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
      .positive("Ukuran file hasil harus lebih dari 0 byte."),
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
  });

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, RawPresignResultSchema);

    if (body.file_size_bytes > MAX_SAVED_RESULT_BYTES) {
      throw new AppApiError(
        "PAYLOAD_TOO_LARGE",
        "Ukuran hasil watermark yang disimpan maksimal 100 MB per file.",
        413,
      );
    }

    const service = await createResultHistoryService();
    const result = await service.presignResultUpload(user.id, body);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

