import { NextResponse } from "next/server";
import {
  createServerAuthSessionService,
  sanitizeNextRedirectPath,
} from "@/server/auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextPath = sanitizeNextRedirectPath(url.searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=oauth", url.origin), {
      status: 302,
    });
  }

  const service = await createServerAuthSessionService();
  const ok = await service.exchangeOAuthCode(code);

  if (!ok) {
    return NextResponse.redirect(new URL("/login?error=oauth", url.origin), {
      status: 302,
    });
  }

  return NextResponse.redirect(new URL(nextPath, url.origin), {
    status: 302,
  });
}

