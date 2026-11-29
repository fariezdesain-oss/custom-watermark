import { NextResponse } from "next/server";
import {
  createServerAuthSessionService,
  RegisterRequestSchema,
} from "@/server/auth";
import { handleRouteError, parseJsonBody } from "@/server/http";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, RegisterRequestSchema);
    const service = await createServerAuthSessionService();
    const result = await service.registerWithPassword(body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}

