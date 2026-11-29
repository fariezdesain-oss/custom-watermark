import "../editor.css";
import type { Metadata } from "next";
import { ImageEditorClient } from "@/components/editor/ImageEditorClient";
import { loadEditorInitialContext } from "@/server/editor-context";

export const metadata: Metadata = {
  title: "Editor Watermark Gambar",
};

export const dynamic = "force-dynamic";

export default async function ImageEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ guest?: string; preset?: string }>;
}) {
  const params = await searchParams;
  const ctx = await loadEditorInitialContext(params);

  return (
    <ImageEditorClient
      isAuthenticated={ctx.isAuthenticated}
      initialGuestMode={ctx.isGuestMode}
      initialConfig={ctx.initialConfig}
      initialFormat={ctx.initialFormat}
      initialAutoSave={ctx.initialAutoSave}
      initialPresets={ctx.initialPresets}
      initialPresetId={ctx.initialPresetId}
    />
  );
}
