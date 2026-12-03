import { handleCronCleanup } from "@/server/results/results-service";

export async function GET(request: Request) {
  return handleCronCleanup(request);
}

export async function POST(request: Request) {
  return handleCronCleanup(request);
}
