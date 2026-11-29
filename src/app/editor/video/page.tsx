import "../../editor.css";
import type { Metadata } from "next";
import { VideoEditorClient } from "@/components/editor/VideoEditorClient";
import { getOptionalAuthenticatedUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "Editor Watermark Video",
};

export const dynamic = "force-dynamic";

export default async function VideoEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ guest?: string }>;
}) {
  const [params, user] = await Promise.all([
    searchParams,
    getOptionalAuthenticatedUser(),
  ]);

  return (
    <VideoEditorClient
      isAuthenticated={Boolean(user)}
      initialGuestMode={params.guest === "1"}
    />
  );
}

