import { NextResponse } from "next/server";
import { ResultListQuerySchema } from "@/core/domain";
import { requireAuthenticatedUser } from "@/server/auth";
import { AppApiError, handleRouteError } from "@/server/http";
import { createResultHistoryService } from "@/server/results";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const parsed = ResultListQuerySchema.safeParse({
      media_type: searchParams.get("media_type") ?? undefined,
      q: searchParams.get("q") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
      offset: searchParams.get("offset") ?? undefined,
    });

    if (!parsed.success) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Parameter query riwayat tidak valid.",
        400,
      );
    }

    const service = await createResultHistoryService();
    const result = await service.listResults(user.id, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

