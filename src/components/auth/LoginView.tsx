"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import {
  NbButton,
  NbCard,
  NbCardHead,
  NbField,
  NbInput,
  NbLinkButton,
} from "@/components/ui";
import { loginWithApi, startGoogleOAuth } from "@/lib/auth-client";

export interface LoginViewProps {
  oauthError?: boolean;
  nextPath?: string;
  onLoginSubmit?: (payload: { email: string; password: string }) => Promise<void>;
  onGoogleLogin?: () => Promise<void>;
}

export function LoginView({
  oauthError = false,
  nextPath = "/editor",
  onLoginSubmit,
  onGoogleLogin,
}: LoginViewProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "success">(
    oauthError ? "error" : "idle"
  );
  const [statusMessage, setStatusMessage] = useState<string>(
    oauthError
      ? "Autentikasi Google gagal atau dibatalkan. Silakan coba masuk lagi."
      : ""
  );

  const safeNext =
    nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/editor";

  const validate = (): boolean => {
    const nextErrors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email =
        "Masukkan alamat email yang valid (contoh: nama@domain.com).";
    }
    if (password.length < 8) {
      nextErrors.password = "Kata sandi minimal 8 karakter.";
    }
    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) {
      setStatus("error");
      setStatusMessage("Periksa kembali alamat email dan kata sandi Anda.");
      return;
    }

    setStatus("loading");
    setStatusMessage("Memverifikasi akun dan memuat pengaturan...");
    try {
      if (onLoginSubmit) {
        await onLoginSubmit({ email: email.trim(), password });
      } else {
        await loginWithApi({ email: email.trim(), password });
        router.push(safeNext);
        router.refresh();
      }
      setStatus("success");
      setStatusMessage("Berhasil masuk. Mengarahkan ke Editor...");
    } catch (err) {
      setStatus("error");
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Email atau kata sandi tidak sesuai. Silakan coba lagi."
      );
    }
  };

  const handleGoogleClick = async () => {
    setStatus("loading");
    setStatusMessage("Menghubungkan ke Google OAuth...");
    try {
      if (onGoogleLogin) {
        await onGoogleLogin();
      } else {
        await startGoogleOAuth(safeNext);
      }
    } catch (err) {
      setStatus("error");
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Gagal memulai masuk dengan Google."
      );
    }
  };

  return (
    <AppShell
      navItems={[
        { label: "Beranda", href: "/" },
        { label: "Masuk", href: "/login", tone: "blue", active: true },
        { label: "Daftar", href: "/register", tone: "green" },
      ]}
      navLabel="Navigasi autentikasi"
      actions={
        <NbLinkButton href="/editor?guest=1" variant="blue" size="sm">
          Mode Tamu
        </NbLinkButton>
      }
      footerText="Custom Watermark · Autentikasi Email & Google OAuth"
      footerLinks={[
        { label: "Beranda", href: "/" },
        { label: "Daftar Akun Baru", href: "/register" },
        { label: "Mode Tamu", href: "/editor?guest=1" },
      ]}
    >
      <div className="cw-page-head">
        <div className="cw-page-head__copy">
          <h1>Masuk ke Akun Custom Watermark</h1>
          <p>
            Masuk untuk memuat Preset Watermark dan Konfigurasi Watermark default Anda,
            atau lanjut memakai Mode Tamu tanpa menyimpan ke akun.
          </p>
        </div>
        <NbLinkButton href="/register" variant="green">
          Daftar Akun Baru
        </NbLinkButton>
      </div>

      <div className="cw-auth-grid">
        <NbCard as="section" aria-labelledby="judul-form-masuk">
          <NbCardHead tone="blue" id="judul-form-masuk">
            Masuk dengan Email atau Google
          </NbCardHead>

          {status !== "idle" ? (
            <div
              className="cw-state-box mb-4"
              data-state={status}
              role={status === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              <strong>
                {status === "loading"
                  ? "Memeriksa Session Akun"
                  : status === "success"
                    ? "Session Aktif Terverifikasi"
                    : "Gagal Masuk Akun"}
              </strong>
              <span>{statusMessage}</span>
            </div>
          ) : null}

          <form className="cw-form-stack" onSubmit={handleSubmit} noValidate>
            <NbField
              id="login-email"
              label="Alamat Email"
              hint="Gunakan email akun yang sudah terdaftar."
              error={fieldErrors.email}
            >
              <NbInput
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="nama@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={
                  fieldErrors.email ? "login-email-error" : "login-email-hint"
                }
                required
              />
            </NbField>

            <NbField
              id="login-password"
              label="Kata Sandi"
              hint="Minimal 8 karakter sesuai ketentuan autentikasi akun."
              error={fieldErrors.password}
            >
              <NbInput
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Minimal 8 karakter"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password
                    ? "login-password-error"
                    : "login-password-hint"
                }
                required
              />
            </NbField>

            <NbButton
              type="submit"
              variant="primary"
              size="lg"
              disabled={status === "loading"}
            >
              {status === "loading" ? "Memproses Masuk..." : "Masuk ke Editor"}
            </NbButton>
          </form>

          <div className="cw-divider-label my-5">ATAU</div>

          <div className="cw-form-stack">
            <NbButton
              type="button"
              variant="white"
              disabled={status === "loading"}
              onClick={handleGoogleClick}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="square"
                strokeLinejoin="miter"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="8" />
                <path d="M12 12h7M12 12l-4-6" />
              </svg>
              <span>Masuk dengan Google</span>
            </NbButton>

            <div className="nb-row justify-between border-t-[3px] border-[var(--vk-color-border)] pt-3">
              <NbLinkButton href="/register" variant="green" size="sm">
                Belum punya akun? Daftar
              </NbLinkButton>
              <NbLinkButton href="/editor?guest=1" variant="blue" size="sm">
                Lanjut sebagai Tamu
              </NbLinkButton>
            </div>
          </div>
        </NbCard>

        <aside className="cw-form-stack">
          <NbCard as="div" tint="purple">
            <NbCardHead tone="purple">Keuntungan Masuk Akun</NbCardHead>
            <p className="mb-4">
              Seluruh aset pribadi Anda terisolasi per akun menggunakan akses terautentikasi
              dan signed URL berumur pendek.
            </p>
            <ul className="cw-benefit-list cw-tabular">
              <li>Simpan hingga 20 Preset Watermark (maks 10 MB per file)</li>
              <li>Riwayat Hasil Watermark tersimpan otomatis selama 30 hari</li>
              <li>Kuota Penyimpanan privat 250 MB per akun gratis</li>
              <li>Konfigurasi Watermark default langsung aktif di editor</li>
            </ul>
            <NbLinkButton href="/register" variant="green">
              Buat Akun Gratis Sekarang
            </NbLinkButton>
          </NbCard>

          <NbCard as="div" tint="orange">
            <NbCardHead tone="orange">Proses Cepat Tanpa Akun</NbCardHead>
            <p className="mb-4">
              Mode Tamu membuka Editor Watermark Gambar dan Video secara penuh untuk diproses
              dan diunduh langsung dari browser tanpa login.
            </p>
            <NbLinkButton href="/editor?guest=1" variant="blue">
              Buka Editor Mode Tamu
            </NbLinkButton>
          </NbCard>
        </aside>
      </div>
    </AppShell>
  );
}
