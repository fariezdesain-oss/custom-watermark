import { VideoEditorWorkspace } from "@/components/editor/VideoEditorWorkspace";
import {
  buildEditorPathWithQuery,
  requirePageSession,
} from "@/server/auth/route-guard";
import { resolveEditorBootstrap } from "@/server/settings/settings-service";

export const dynamic = "force-dynamic";

interface VideoEditorPageProps {
  searchParams: Promise<{ preset?: string; config?: string }>;
}

export default async function VideoEditorPage({
  searchParams,
}: VideoEditorPageProps) {
  const params = await searchParams;
  const session = await requirePageSession(
    buildEditorPathWithQuery("/editor/video", params),
  );
  const bootstrap = await resolveEditorBootstrap(session.user, params);

  return <VideoEditorWorkspace {...bootstrap} />;
}
