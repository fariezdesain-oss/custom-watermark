import { NextResponse } from "next/server";
import { ConfirmResultRequestSchema } from "@/core/domain";
import { requireAuthenticatedUser } from "@/server/auth";
import { handleRouteError, parseJsonBody } from "@/server/http";
import { createResultHistoryService } from "@/server/results";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, ConfirmResultRequestSchema);
    const service = await createResultHistoryService();
    const result = await service.confirmResultUpload(user.id, body.result_id);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}

