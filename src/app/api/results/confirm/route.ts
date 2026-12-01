import { handleConfirmResult } from "@/server/results/results-service";

export async function POST(request: Request) {
  return handleConfirmResult(request);
}
