import { VideoEditorWorkspace } from "@/components/editor/VideoEditorWorkspace";
import { parseWatermarkConfigParam } from "@/lib/results-client";
import { requirePageSession } from "@/server/auth/route-guard";

export const dynamic = "force-dynamic";

interface VideoEditorPageProps {
  searchParams: Promise<{ preset?: string; config?: string }>;
}

export default async function VideoEditorPage({
  searchParams,
}: VideoEditorPageProps) {
  await requirePageSession("/editor/video");
  const params = await searchParams;
  const presetId = typeof params.preset === "string" ? params.preset : null;
  const parsedConfig = parseWatermarkConfigParam(params.config);

  return (
    <VideoEditorWorkspace
      initialPresetId={presetId}
      initialConfig={parsedConfig}
    />
  );
}
