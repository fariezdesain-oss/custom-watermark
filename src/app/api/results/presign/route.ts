import { handlePresignResult } from "@/server/results/results-service";

export async function POST(request: Request) {
  return handlePresignResult(request);
}
