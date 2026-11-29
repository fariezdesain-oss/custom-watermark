import "../auth.css";
import type { Metadata } from "next";
import { RegisterView } from "@/components/auth/RegisterView";

export const metadata: Metadata = {
  title: "Daftar Akun Baru",
};

export default function RegisterPage() {
  return <RegisterView />;
}

