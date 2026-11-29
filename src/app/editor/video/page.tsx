import "../../editor.css";
import type { Metadata } from "next";
import { VideoEditorClient } from "@/components/editor/VideoEditorClient";
import type { EditorPresetSummary } from "@/components/editor/WatermarkControlsPanel";
import { getOptionalAuthenticatedUser } from "@/server/auth";
import { createWatermarkPresetService } from "@/server/watermarks";

export const metadata: Metadata = {
  title: "Editor Watermark Video",
};

export const dynamic = "force-dynamic";

export default async function VideoEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ guest?: string; preset?: string }>;
}) {
  const [params, user] = await Promise.all([
    searchParams,
    getOptionalAuthenticatedUser(),
  ]);

  let initialPresets: EditorPresetSummary[] = [];
  if (user && params.guest !== "1") {
    try {
      const presetService = await createWatermarkPresetService();
      const listed = await presetService.listPresets(user.id);
      initialPresets = listed.items.map((item) => ({
        id: item.id,
        name: item.name,
        is_default: item.is_default,
        preview_url: item.preview_url,
      }));
    } catch {
      initialPresets = [];
    }
  }

  return (
    <VideoEditorClient
      isAuthenticated={Boolean(user)}
      initialGuestMode={params.guest === "1"}
      initialPresets={initialPresets}
      initialPresetId={params.preset}
    />
  );
}
