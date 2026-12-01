import { PresetsWorkspace } from "@/components/presets/PresetsWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";

export const dynamic = "force-dynamic";

export default async function PresetsPage() {
  await requirePageSession("/presets");

  return <PresetsWorkspace />;
}
