import "./landing.css";
import { LandingContent } from "@/components/landing/LandingContent";
import { getOptionalAuthenticatedUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getOptionalAuthenticatedUser();
  return <LandingContent isAuthenticated={Boolean(user)} />;
}
