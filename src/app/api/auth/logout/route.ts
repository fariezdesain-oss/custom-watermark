import { NextResponse } from "next/server";
import {
  createServerAuthSessionService,
  LogoutRequestSchema,
} from "@/server/auth";
import { handleRouteError, parseJsonBody } from "@/server/http";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, LogoutRequestSchema);
    const service = await createServerAuthSessionService();
    await service.logout(body.scope);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}

