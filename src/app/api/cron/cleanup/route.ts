import { handleCronCleanup } from "@/server/results/results-service";

export async function POST(request: Request) {
  return handleCronCleanup(request);
}
