import { VideoEditorWorkspace } from "@/components/editor/VideoEditorWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";

export const dynamic = "force-dynamic";

export default async function VideoEditorPage() {
  await requirePageSession("/editor/video");

  return <VideoEditorWorkspace />;
}
