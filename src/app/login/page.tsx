import "../auth.css";
import type { Metadata } from "next";
import { LoginView } from "@/components/auth/LoginView";

export const metadata: Metadata = {
  title: "Masuk Akun",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  return (
    <LoginView
      oauthError={params.error === "oauth"}
      nextPath={params.next ?? "/editor"}
    />
  );
}
