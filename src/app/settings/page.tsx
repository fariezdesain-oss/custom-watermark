import type { Metadata } from "next";
import { getOptionalAuthenticatedUser } from "@/server/auth";
import { createUserSettingsService } from "@/server/settings";
import { SettingsView } from "@/components/settings/SettingsView";
import "./settings.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pengaturan Akun & Default | Custom Watermark",
  description:
    "Atur Konfigurasi Watermark default, preferensi tema Terang/Gelap/Sistem, cache FFmpeg PWA, dan keamanan session perangkat.",
};

export default async function SettingsPage() {
  const user = await getOptionalAuthenticatedUser();

  if (!user) {
    return <SettingsView isAuthenticated={false} />;
  }

  let data: Awaited<
    ReturnType<Awaited<ReturnType<typeof createUserSettingsService>>["getAccountSettings"]>
  > | null = null;
  try {
    const service = await createUserSettingsService();
    data = await service.getAccountSettings(user.id);
  } catch {
    data = null;
  }

  return (
    <SettingsView
      isAuthenticated
      initialProfile={data?.profile}
      initialSettings={data?.settings}
      initialUsage={data?.usage}
    />
  );
}

