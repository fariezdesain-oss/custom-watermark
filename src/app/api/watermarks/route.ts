import { handleListWatermarks } from "@/server/watermarks/watermark-service";

export async function GET(request: Request) {
  return handleListWatermarks(request);
}
