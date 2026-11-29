import { NextResponse } from "next/server";
import { z } from "zod";
import {
  WatermarkMimeTypeSchema,
  WatermarkNameSchema,
} from "@/core/domain";
import { requireAuthenticatedUser } from "@/server/auth";
import { AppApiError, handleRouteError, parseJsonBody } from "@/server/http";
import { createWatermarkPresetService } from "@/server/watermarks";
import { MAX_WATERMARK_PRESET_BYTES } from "@/shared/constants";

export const dynamic = "force-dynamic";

// Validate structure + MIME first so oversized files return HTTP 413 explicitly
const RawPresignWatermarkSchema = z.object({
  name: WatermarkNameSchema,
  mime_type: WatermarkMimeTypeSchema,
  file_size_bytes: z
    .number()
    .int()
    .positive("Ukuran file harus lebih dari 0 byte."),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, RawPresignWatermarkSchema);

    if (body.file_size_bytes > MAX_WATERMARK_PRESET_BYTES) {
      throw new AppApiError(
        "PAYLOAD_TOO_LARGE",
        "Ukuran gambar watermark maksimal 10 MB per preset.",
        413,
      );
    }

    const service = await createWatermarkPresetService();
    const result = await service.presignPresetUpload(user.id, body);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

