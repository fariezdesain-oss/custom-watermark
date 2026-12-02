import { VideoEditorWorkspace } from "@/components/editor/VideoEditorWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";
import { resolveEditorBootstrap } from "@/server/settings/settings-service";

export const dynamic = "force-dynamic";

interface VideoEditorPageProps {
  searchParams: Promise<{ preset?: string; config?: string }>;
}

export default async function VideoEditorPage({
  searchParams,
}: VideoEditorPageProps) {
  const session = await requirePageSession("/editor/video");
  const bootstrap = await resolveEditorBootstrap(
    session.user,
    await searchParams,
  );

  return <VideoEditorWorkspace {...bootstrap} />;
}
