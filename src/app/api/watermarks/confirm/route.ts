import { NextResponse } from "next/server";
import { ConfirmWatermarkRequestSchema } from "@/core/domain";
import { requireAuthenticatedUser } from "@/server/auth";
import { handleRouteError, parseJsonBody } from "@/server/http";
import { createWatermarkPresetService } from "@/server/watermarks";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, ConfirmWatermarkRequestSchema);
    const service = await createWatermarkPresetService();
    const result = await service.confirmPresetUpload(user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}

