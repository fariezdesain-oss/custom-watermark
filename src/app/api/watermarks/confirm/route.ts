import { handleConfirmWatermark } from "@/server/watermarks/watermark-service";

export async function POST(request: Request) {
  return handleConfirmWatermark(request);
}
