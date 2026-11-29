import type { Metadata } from "next";
import { getOptionalAuthenticatedUser } from "@/server/auth";
import { HistoryView } from "@/components/history/HistoryView";
import "./history.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Riwayat Hasil Tersimpan | Custom Watermark",
  description:
    "Unduh ulang Hasil Watermark privat selama 30 hari, kelola kuota 250 MB, atau muat ulang konfigurasi ke editor.",
};

export default async function HistoryPage() {
  const user = await getOptionalAuthenticatedUser();
  return <HistoryView isAuthenticated={Boolean(user)} />;
}

