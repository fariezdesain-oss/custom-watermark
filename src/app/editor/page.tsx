import { ImageEditorWorkspace } from "@/components/editor/ImageEditorWorkspace";
import {
  buildEditorPathWithQuery,
  requirePageSession,
} from "@/server/auth/route-guard";
import { resolveEditorBootstrap } from "@/server/settings/settings-service";

export const dynamic = "force-dynamic";

interface ImageEditorPageProps {
  searchParams: Promise<{ preset?: string; config?: string }>;
}

export default async function ImageEditorPage({
  searchParams,
}: ImageEditorPageProps) {
  const params = await searchParams;
  const session = await requirePageSession(
    buildEditorPathWithQuery("/editor", params),
  );
  const bootstrap = await resolveEditorBootstrap(session.user, params);

  return <ImageEditorWorkspace {...bootstrap} />;
}
