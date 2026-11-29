import { NextResponse } from "next/server";
import {
  createServerAuthSessionService,
  LoginRequestSchema,
} from "@/server/auth";
import { handleRouteError, parseJsonBody } from "@/server/http";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, LoginRequestSchema);
    const service = await createServerAuthSessionService();
    const result = await service.loginWithPassword(body);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}

