import { ImageEditorWorkspace } from "@/components/editor/ImageEditorWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";

export const dynamic = "force-dynamic";

export default async function ImageEditorPage() {
  await requirePageSession("/editor");

  return <ImageEditorWorkspace />;
}
