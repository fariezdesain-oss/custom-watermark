import { ImageEditorWorkspace } from "@/components/editor/ImageEditorWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";
import { resolveEditorBootstrap } from "@/server/settings/settings-service";

export const dynamic = "force-dynamic";

interface ImageEditorPageProps {
  searchParams: Promise<{ preset?: string; config?: string }>;
}

export default async function ImageEditorPage({
  searchParams,
}: ImageEditorPageProps) {
  const session = await requirePageSession("/editor");
  const bootstrap = await resolveEditorBootstrap(
    session.user,
    await searchParams,
  );

  return <ImageEditorWorkspace {...bootstrap} />;
}
