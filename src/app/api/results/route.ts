import { handleListResults } from "@/server/results/results-service";

export async function GET(request: Request) {
  return handleListResults(request);
}
