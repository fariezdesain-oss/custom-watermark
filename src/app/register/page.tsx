import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { sanitizeNextPath } from "@/server/auth/route-guard";
import { getAuthenticatedSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

interface RegisterPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : "";
  const nextPath = rawNext ? sanitizeNextPath(rawNext) : "/editor";

  try {
    const session = await getAuthenticatedSession();
    if (session) {
      redirect(nextPath);
    }
  } catch {
    // Allow rendering /register cleanly during build or transient DB error.
  }

  return <RegisterForm nextPath={nextPath} />;
}
