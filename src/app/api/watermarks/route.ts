import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/server/auth";
import { handleRouteError } from "@/server/http";
import { createWatermarkPresetService } from "@/server/watermarks";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    const service = await createWatermarkPresetService();
    const result = await service.listPresets(user.id);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

