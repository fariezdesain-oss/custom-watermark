import { LandingView } from "@/components/landing/LandingView";
import { getAuthenticatedSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let isAuthenticated = false;
  try {
    const session = await getAuthenticatedSession();
    isAuthenticated = Boolean(session);
  } catch {
    isAuthenticated = false;
  }

  return <LandingView isAuthenticated={isAuthenticated} />;
}
