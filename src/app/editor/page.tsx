import { ImageEditorWorkspace } from "@/components/editor/ImageEditorWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";

export const dynamic = "force-dynamic";

interface ImageEditorPageProps {
  searchParams: Promise<{ preset?: string }>;
}

export default async function ImageEditorPage({
  searchParams,
}: ImageEditorPageProps) {
  await requirePageSession("/editor");
  const params = await searchParams;
  const presetId = typeof params.preset === "string" ? params.preset : null;

  return <ImageEditorWorkspace initialPresetId={presetId} />;
}
