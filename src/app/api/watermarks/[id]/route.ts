import { NextResponse } from "next/server";
import { z } from "zod";
import { UpdateWatermarkRequestSchema } from "@/core/domain";
import { requireAuthenticatedUser } from "@/server/auth";
import { AppApiError, handleRouteError, parseJsonBody } from "@/server/http";
import { createWatermarkPresetService } from "@/server/watermarks";

export const dynamic = "force-dynamic";

const IdParamSchema = z.string().uuid("ID preset watermark tidak valid.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function parseIdParam(context: RouteContext): Promise<string> {
  const { id } = await context.params;
  const parsed = IdParamSchema.safeParse(id);
  if (!parsed.success) {
    throw new AppApiError(
      "INVALID_PRESET_ID",
      parsed.error.issues[0]?.message ?? "ID preset watermark tidak valid.",
      400,
    );
  }
  return parsed.data;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireAuthenticatedUser();
    const presetId = await parseIdParam(context);
    const body = await parseJsonBody(request, UpdateWatermarkRequestSchema);
    const service = await createWatermarkPresetService();
    const result = await service.updatePreset(user.id, presetId, body);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthenticatedUser();
    const presetId = await parseIdParam(context);
    const service = await createWatermarkPresetService();
    const result = await service.deletePreset(user.id, presetId);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

