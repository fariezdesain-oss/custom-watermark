"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import {
  NbBadge,
  NbButton,
  NbCard,
  NbCardHead,
  NbField,
  NbInput,
  NbLinkButton,
} from "@/components/ui";
import { registerWithApi, startGoogleOAuth } from "@/lib/auth-client";

export interface RegisterViewProps {
  onRegisterSubmit?: (payload: {
    display_name: string;
    email: string;
    password: string;
  }) => Promise<{ requiresVerification?: boolean } | void>;
  onGoogleRegister?: () => Promise<void>;
}

export function RegisterView({
  onRegisterSubmit,
  onGoogleRegister,
}: RegisterViewProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "success">(
    "idle"
  );
  const [statusMessage, setStatusMessage] = useState("");

  const validate = (): boolean => {
    const next: typeof fieldErrors = {};
    if (!displayName.trim()) {
      next.displayName = "Nama tampilan wajib diisi.";
    } else if (displayName.trim().length > 120) {
      next.displayName = "Nama tampilan maksimal 120 karakter.";
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      next.email = "Masukkan alamat email yang valid (contoh: nama@domain.com).";
    }
    if (password.length < 8) {
      next.password = "Kata sandi minimal 8 karakter.";
    }
    if (confirmPassword !== password) {
      next.confirmPassword = "Konfirmasi kata sandi belum cocok.";
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) {
      setStatus("error");
      setStatusMessage(
        "Pastikan nama tampilan, format email, kata sandi min. 8 karakter, dan konfirmasi cocok."
      );
      return;
    }

    setStatus("loading");
    setStatusMessage("Membuat akun dan menyiapkan pengaturan default watermark...");
    try {
      let result: { requiresVerification?: boolean } | void;
      if (onRegisterSubmit) {
        result = await onRegisterSubmit({
          display_name: displayName.trim(),
          email: email.trim(),
          password,
        });
      } else {
        result = await registerWithApi({
          display_name: displayName.trim(),
          email: email.trim(),
          password,
        });
        if (!result.requiresVerification) {
          router.push("/editor");
          router.refresh();
        }
      }
      setStatus("success");
      setStatusMessage(
        result?.requiresVerification
          ? "Akun terdaftar. Cek email Anda untuk verifikasi sebelum masuk."
          : "Akun berhasil terdaftar. Mengarahkan ke Editor..."
      );
    } catch (err) {
      setStatus("error");
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Pendaftaran gagal diproses. Silakan coba lagi."
      );
    }
  };

  const handleGoogleClick = async () => {
    setStatus("loading");
    setStatusMessage("Menghubungkan ke Google OAuth...");
    try {
      if (onGoogleRegister) {
        await onGoogleRegister();
      } else {
        await startGoogleOAuth("/editor");
      }
    } catch (err) {
      setStatus("error");
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Gagal memulai pendaftaran dengan Google."
      );
    }
  };

  return (
    <AppShell
      navItems={[
        { label: "Beranda", href: "/" },
        { label: "Masuk", href: "/login", tone: "blue" },
        { label: "Daftar", href: "/register", tone: "green", active: true },
      ]}
      navLabel="Navigasi pendaftaran"
      actions={
        <NbLinkButton href="/editor?guest=1" variant="blue" size="sm">
          Mode Tamu
        </NbLinkButton>
      }
      footerText="Custom Watermark · Pendaftaran Akun Gratis"
      footerLinks={[
        { label: "Beranda", href: "/" },
        { label: "Masuk Akun", href: "/login" },
        { label: "Mode Tamu", href: "/editor?guest=1" },
      ]}
    >
      <div className="cw-page-head">
        <div className="cw-page-head__copy">
          <h1>Daftar Akun Baru</h1>
          <p>
            Buat akun gratis untuk menyimpan Preset Watermark, Konfigurasi Watermark
            default, dan Riwayat Hasil selama 30 hari secara privat.
          </p>
        </div>
        <NbLinkButton href="/login" variant="white">
          Sudah Punya Akun? Masuk
        </NbLinkButton>
      </div>

      <div className="cw-auth-grid">
        <NbCard as="section" aria-labelledby="judul-form-daftar">
          <NbCardHead tone="green" id="judul-form-daftar">
            Buat Akun Email atau Google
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
                  ? "Membuat Akun dan Profil Awal"
                  : status === "success"
                    ? "Akun Berhasil Terdaftar"
                    : "Gagal Daftar: Validasi Formulir"}
              </strong>
              <span>{statusMessage}</span>
            </div>
          ) : null}

          <form className="cw-form-stack" onSubmit={handleSubmit} noValidate>
            <NbField
              id="reg-nama"
              label="Nama Tampilan"
              error={fieldErrors.displayName}
            >
              <NbInput
                id="reg-nama"
                name="display_name"
                type="text"
                autoComplete="name"
                placeholder="Nama tampilan Anda"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.displayName)}
                aria-describedby={
                  fieldErrors.displayName ? "reg-nama-error" : undefined
                }
                required
              />
            </NbField>

            <NbField
              id="reg-email"
              label="Alamat Email"
              error={fieldErrors.email}
            >
              <NbInput
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="nama@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={
                  fieldErrors.email ? "reg-email-error" : undefined
                }
                required
              />
            </NbField>

            <NbField
              id="reg-password"
              label="Kata Sandi"
              hint="Gunakan minimal 8 karakter agar akun aman."
              error={fieldErrors.password}
            >
              <NbInput
                id="reg-password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimal 8 karakter"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password
                    ? "reg-password-error"
                    : "reg-password-hint"
                }
                required
              />
            </NbField>

            <NbField
              id="reg-confirm"
              label="Konfirmasi Kata Sandi"
              error={fieldErrors.confirmPassword}
            >
              <NbInput
                id="reg-confirm"
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                placeholder="Ulangi kata sandi Anda"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                aria-describedby={
                  fieldErrors.confirmPassword ? "reg-confirm-error" : undefined
                }
                required
              />
            </NbField>

            <NbButton
              type="submit"
              variant="green"
              size="lg"
              disabled={status === "loading"}
            >
              {status === "loading" ? "Membuat Akun..." : "Daftar Akun Baru"}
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
              <span>Daftar dengan Google</span>
            </NbButton>

            <div className="nb-row justify-between border-t-[3px] border-[var(--vk-color-border)] pt-3">
              <NbLinkButton href="/login" variant="white" size="sm">
                Kembali ke Masuk
              </NbLinkButton>
              <NbLinkButton href="/editor?guest=1" variant="blue" size="sm">
                Lanjut sebagai Tamu
              </NbLinkButton>
            </div>
          </div>
        </NbCard>

        <aside className="cw-form-stack">
          <NbCard as="div" tint="orange">
            <NbCardHead tone="orange">Batas Kuota Akun Gratis (MVP)</NbCardHead>
            <p className="mb-4">
              Semua angka berikut adalah batas sistem per akun agar penyimpanan privat
              tetap berjalan tanpa biaya.
            </p>

            <div className="cw-quota-rows cw-tabular">
              <div className="cw-quota-row">
                <span>Upload gambar lokal editor</span>
                <NbBadge variant="blue">Maks 100 MB</NbBadge>
              </div>
              <div className="cw-quota-row">
                <span>Jumlah Preset Watermark</span>
                <NbBadge variant="purple">Maks 20 preset</NbBadge>
              </div>
              <div className="cw-quota-row">
                <span>Ukuran per file preset</span>
                <NbBadge variant="pink">Maks 10 MB</NbBadge>
              </div>
              <div className="cw-quota-row">
                <span>Total Kuota Penyimpanan</span>
                <NbBadge variant="green">250 MB / akun</NbBadge>
              </div>
              <div className="cw-quota-row">
                <span>Masa simpan Hasil Watermark</span>
                <NbBadge variant="yellow">30 hari otomatis</NbBadge>
              </div>
            </div>

            <NbLinkButton href="/editor?guest=1" variant="blue">
              Coba Editor Mode Tamu Dulu
            </NbLinkButton>
          </NbCard>

          <NbCard as="div" tint="purple">
            <NbCardHead tone="purple">Isolasi Data &amp; Privasi Media</NbCardHead>
            <p className="m-0">
              Media Sumber mentah diproses di browser dan tidak diunggah ke server. Preset
              dan hasil yang Anda pilih untuk disimpan diakses memakai signed URL privat
              berumur pendek.
            </p>
          </NbCard>
        </aside>
      </div>
    </AppShell>
  );
}
