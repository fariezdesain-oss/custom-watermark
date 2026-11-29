import type { Metadata } from "next";
import { getOptionalAuthenticatedUser } from "@/server/auth";
import { PresetsView } from "@/components/presets/PresetsView";
import "./presets.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Preset Watermark Saya | Custom Watermark",
  description:
    "Kelola koleksi file Watermark Custom privat (maks 20 preset, 10 MB per preset) untuk dipakai sekali klik di editor.",
};

export default async function PresetsPage() {
  const user = await getOptionalAuthenticatedUser();
  return <PresetsView isAuthenticated={Boolean(user)} />;
}

