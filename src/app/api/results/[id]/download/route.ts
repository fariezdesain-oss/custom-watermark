import { handleDownloadResult } from "@/server/results/results-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleDownloadResult(request, id);
}
