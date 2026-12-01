import { handleDeleteResult } from "@/server/results/results-service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleDeleteResult(request, id);
}
