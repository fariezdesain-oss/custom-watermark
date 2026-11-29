import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/server/auth";
import { AppApiError, handleRouteError } from "@/server/http";
import { createQuotaService } from "@/server/quota";
import { createStorageBrokerFromEnv } from "@/server/storage";

export const dynamic = "force-dynamic";

function verifyBearerSecret(
  authHeader: string | null,
  expectedSecret: string | undefined,
): boolean {
  if (!expectedSecret || !expectedSecret.trim()) {
    throw new AppApiError(
      "CRON_NOT_CONFIGURED",
      "CRON_SECRET belum dikonfigurasi pada server.",
      503,
    );
  }
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }

  const provided = authHeader.slice("Bearer ".length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedSecret.trim(), "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  try {
    const ok = verifyBearerSecret(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    );
    if (!ok) {
      throw new AppApiError(
        "UNAUTHORIZED",
        "Token otorisasi cron cleanup tidak valid.",
        401,
      );
    }

    const adminClient = createSupabaseAdminClient();
    if (!adminClient) {
      throw new AppApiError(
        "SERVICE_UNAVAILABLE",
        "Supabase admin client belum dikonfigurasi.",
        503,
      );
    }

    const quota = createQuotaService(adminClient);
    const storage = createStorageBrokerFromEnv(adminClient);

    const summary = await quota.cleanupExpiredResults({
      deleteObjectByKey: (key) => storage.deleteSystemObject(key),
    });

    return NextResponse.json(summary);
  } catch (err) {
    return handleRouteError(err);
  }
}

