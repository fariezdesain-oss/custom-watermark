import {
  handleDeleteWatermark,
  handleUpdateWatermark,
} from "@/server/watermarks/watermark-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleUpdateWatermark(request, id);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleDeleteWatermark(request, id);
}
