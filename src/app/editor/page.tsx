import "../editor.css";
import type { Metadata } from "next";
import { ImageEditorClient } from "@/components/editor/ImageEditorClient";
import { getOptionalAuthenticatedUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "Editor Watermark Gambar",
};

export const dynamic = "force-dynamic";

export default async function ImageEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ guest?: string }>;
}) {
  const [params, user] = await Promise.all([
    searchParams,
    getOptionalAuthenticatedUser(),
  ]);

  return (
    <ImageEditorClient
      isAuthenticated={Boolean(user)}
      initialGuestMode={params.guest === "1"}
    />
  );
}

