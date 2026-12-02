import { SettingsWorkspace } from "@/components/settings/SettingsWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";
import { loadAccountSettingsSnapshot } from "@/server/settings/settings-service";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await requirePageSession("/settings");
  let initialSnapshot = null;

  try {
    initialSnapshot = await loadAccountSettingsSnapshot(session.user);
  } catch {
    initialSnapshot = null;
  }

  return <SettingsWorkspace initialSnapshot={initialSnapshot} />;
}
