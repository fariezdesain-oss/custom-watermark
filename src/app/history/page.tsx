import { HistoryWorkspace } from "@/components/history/HistoryWorkspace";
import { requirePageSession } from "@/server/auth/route-guard";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  await requirePageSession("/history");
  return <HistoryWorkspace />;
}
