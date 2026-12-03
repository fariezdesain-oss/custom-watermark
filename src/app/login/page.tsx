import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { sanitizeNextPath } from "@/server/auth/route-guard";
import { getAuthenticatedSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : "";
  const nextPath = rawNext ? sanitizeNextPath(rawNext) : "/editor";
  const oauthError = typeof params.error === "string" ? params.error : null;

  let session = null;
  try {
    session = await getAuthenticatedSession();
  } catch {
    // Allow rendering /login cleanly if DB check fails on build or transient issue.
  }
  if (session) {
    redirect(nextPath);
  }

  const googleOAuthEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );

  return (
    <LoginForm
      nextPath={nextPath}
      redirectReason={rawNext ? nextPath : null}
      oauthError={oauthError}
      googleOAuthEnabled={googleOAuthEnabled}
    />
  );
}
