import "../../editor.css";
import type { Metadata } from "next";
import { VideoEditorClient } from "@/components/editor/VideoEditorClient";
import { loadEditorInitialContext } from "@/server/editor-context";

export const metadata: Metadata = {
  title: "Editor Watermark Video",
};

export const dynamic = "force-dynamic";

export default async function VideoEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ guest?: string; preset?: string }>;
}) {
  const params = await searchParams;
  const ctx = await loadEditorInitialContext(params);

  return (
    <VideoEditorClient
      isAuthenticated={ctx.isAuthenticated}
      initialGuestMode={ctx.isGuestMode}
      initialConfig={ctx.initialConfig}
      initialAutoSave={ctx.initialAutoSave}
      initialPresets={ctx.initialPresets}
      initialPresetId={ctx.initialPresetId}
    />
  );
}
