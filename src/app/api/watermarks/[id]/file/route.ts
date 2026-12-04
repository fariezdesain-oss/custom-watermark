import { handleGetWatermarkFile } from "@/server/watermarks/watermark-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleGetWatermarkFile(request, id);
}
