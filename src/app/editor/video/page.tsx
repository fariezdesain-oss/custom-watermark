import { VideoEditorWorkspace } from "@/components/editor/VideoEditorWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";

export const dynamic = "force-dynamic";

interface VideoEditorPageProps {
  searchParams: Promise<{ preset?: string }>;
}

export default async function VideoEditorPage({
  searchParams,
}: VideoEditorPageProps) {
  await requirePageSession("/editor/video");
  const params = await searchParams;
  const presetId = typeof params.preset === "string" ? params.preset : null;

  return <VideoEditorWorkspace initialPresetId={presetId} />;
}
