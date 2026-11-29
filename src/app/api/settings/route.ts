import { NextResponse } from "next/server";
import { PatchSettingsRequestSchema } from "@/core/domain";
import { requireAuthenticatedUser } from "@/server/auth";
import { handleRouteError, parseJsonBody } from "@/server/http";
import { createUserSettingsService } from "@/server/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    const service = await createUserSettingsService();
    const result = await service.getAccountSettings(user.id);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, PatchSettingsRequestSchema);
    const service = await createUserSettingsService();
    const result = await service.updateAccountSettings(user.id, body);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

