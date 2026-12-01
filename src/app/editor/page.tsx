import { ImageEditorWorkspace } from "@/components/editor/ImageEditorWorkspace";
import { parseWatermarkConfigParam } from "@/lib/results-client";
import { requirePageSession } from "@/server/auth/route-guard";

export const dynamic = "force-dynamic";

interface ImageEditorPageProps {
  searchParams: Promise<{ preset?: string; config?: string }>;
}

export default async function ImageEditorPage({
  searchParams,
}: ImageEditorPageProps) {
  await requirePageSession("/editor");
  const params = await searchParams;
  const presetId = typeof params.preset === "string" ? params.preset : null;
  const parsedConfig = parseWatermarkConfigParam(params.config);

  return (
    <ImageEditorWorkspace
      initialPresetId={presetId}
      initialConfig={parsedConfig}
    />
  );
}
