import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/server/auth";
import { AppApiError, handleRouteError } from "@/server/http";
import { createResultHistoryService } from "@/server/results";

export const dynamic = "force-dynamic";

const IdSchema = z.string().uuid("ID hasil watermark tidak valid.");

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireAuthenticatedUser();
    const { id } = await context.params;
    const parsed = IdSchema.safeParse(id);
    if (!parsed.success) {
      throw new AppApiError(
        "INVALID_RESULT_ID",
        parsed.error.issues[0]?.message ?? "ID hasil watermark tidak valid.",
        400,
      );
    }

    const service = await createResultHistoryService();
    const result = await service.issueDownloadUrl(user.id, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

