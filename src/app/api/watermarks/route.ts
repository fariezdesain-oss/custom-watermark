import {
  handleCreateWatermarkDirect,
  handleListWatermarks,
} from "@/server/watermarks/watermark-service";

export async function GET(request: Request) {
  return handleListWatermarks(request);
}

export async function POST(request: Request) {
  return handleCreateWatermarkDirect(request);
}
