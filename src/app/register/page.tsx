import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { sanitizeNextPath } from "@/server/auth/route-guard";
import { getAuthenticatedSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

interface RegisterPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : "";
  const nextPath = rawNext ? sanitizeNextPath(rawNext) : "/editor";
  const oauthError = typeof params.error === "string" ? params.error : null;

  let session = null;
  try {
    session = await getAuthenticatedSession();
  } catch {
    // Allow rendering /register cleanly during build or transient DB error.
  }
  if (session) {
    redirect(nextPath);
  }

  const googleOAuthEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );

  return (
    <RegisterForm
      nextPath={nextPath}
      oauthError={oauthError}
      googleOAuthEnabled={googleOAuthEnabled}
    />
  );
}
