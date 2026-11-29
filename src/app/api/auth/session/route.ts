import { NextResponse } from "next/server";
import { getOptionalAuthenticatedUser } from "@/server/auth";
import { handleRouteError } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getOptionalAuthenticatedUser();
    return NextResponse.json({
      authenticated: Boolean(user),
      user,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

