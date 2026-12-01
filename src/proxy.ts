import { NextResponse, type NextRequest } from "next/server";
import { evaluateProxyAuth } from "@/server/auth/route-guard";

/**
 * Next.js 16 route proxy protecting authenticated workspace routes without guest bypass.
 */
export function proxy(request: NextRequest) {
  const decision = evaluateProxyAuth(request);
  if (!decision.allowed && decision.redirectTo) {
    return NextResponse.redirect(decision.redirectTo);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/editor",
    "/editor/:path*",
    "/presets",
    "/presets/:path*",
    "/history",
    "/history/:path*",
    "/settings",
    "/settings/:path*",
  ],
};
