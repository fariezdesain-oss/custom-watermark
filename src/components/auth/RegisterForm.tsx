"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Chrome, Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import {
  SakugaButton,
  type SakugaButtonHandle,
} from "@/components/sakuga/SakugaButton";
import {
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_PRESET_COUNT,
  RESULT_RETENTION_DAYS,
  USER_STORAGE_QUOTA_BYTES,
} from "@/core/constants";
import { authClient } from "@/server/auth/auth-client";
import { AuthPageShell } from "./AuthPageShell";
import {
  formatSocialAuthError,
  GOOGLE_OAUTH_UNCONFIGURED_NOTICE,
} from "./google-auth-helper";

const clientRegisterSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(2, "Nama lengkap atau nama studio minimal 2 karakter.")
    .max(80, "Nama tampilan maksimal 80 karakter."),
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter."),
});

export interface RegisterFormProps {
  nextPath: string;
  googleOAuthEnabled?: boolean;
}

/**
 * Account registration view supporting Email/Password and Google OAuth.
 */
export function RegisterForm({
  nextPath,
  googleOAuthEnabled = true,
}: RegisterFormProps) {
  const router = useRouter();
  const submitBtnRef = useRef<SakugaButtonHandle | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const quotaMb = Math.round(USER_STORAGE_QUOTA_BYTES / (1024 * 1024));
  const uploadMb = Math.round(MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024));

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = clientRegisterSchema.safeParse({
      display_name: displayName,
      email,
      password,
    });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ??
          "Periksa kembali data pendaftaran Anda.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: { code?: string; message?: string };
      } | null;

      if (!response.ok) {
        if (response.status === 409) {
          setErrorMessage(
            payload?.error?.message ??
              "Email sudah terdaftar. Silakan masuk melalui halaman Masuk Akun.",
          );
          return;
        }
        setErrorMessage(
          payload?.error?.message ??
            "Pendaftaran gagal diproses. Coba beberapa saat lagi.",
        );
        return;
      }

      submitBtnRef.current?.done(1.4);
      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMessage(
        "Koneksi ke server gagal. Periksa jaringan Anda lalu ulangi pendaftaran.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleRegister = async () => {
    setErrorMessage(null);
    if (!googleOAuthEnabled) {
      setErrorMessage(GOOGLE_OAUTH_UNCONFIGURED_NOTICE);
      return;
    }
    setIsGoogleLoading(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: nextPath,
      });
      if (result?.error) {
        setErrorMessage(
          formatSocialAuthError(
            result.error.message,
            "Pendaftaran Google belum tersedia atau dibatalkan.",
          ),
        );
      }
    } catch {
      setErrorMessage(
        "Gagal memulai pendaftaran Google. Pastikan konfigurasi OAuth aktif atau daftar lewat email.",
      );
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const quotaSummaryGrid = (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-2.5 text-sm">
        <span>Koleksi Preset Watermark</span>
        <strong className="cel-mono">Maks {MAX_PRESET_COUNT} preset</strong>
      </div>
      <div className="flex items-center justify-between rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-2.5 text-sm">
        <span>Kuota Penyimpanan Privat</span>
        <strong className="cel-mono">{quotaMb} MB / akun</strong>
      </div>
      <div className="flex items-center justify-between rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-2.5 text-sm">
        <span>Masa Simpan Riwayat Hasil</span>
        <strong className="cel-mono">{RESULT_RETENTION_DAYS} hari</strong>
      </div>
      <div className="flex items-center justify-between rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-2.5 text-sm">
        <span>Upload Gambar Editor</span>
        <strong className="cel-mono">Hingga {uploadMb} MB</strong>
      </div>
    </div>
  );

  return (
    <AuthPageShell
      asideHeading="Yang Anda dapatkan di akun gratis"
      asideSummary="Data setiap pengguna dipisahkan secara ketat melalui session server terverifikasi dan penyimpanan privat."
      asideCtaHref={`/login?next=${encodeURIComponent(nextPath)}`}
      asideCtaLabel="Kembali ke Halaman Masuk"
      asideBody={quotaSummaryGrid}
    >
      <ScrollWordHeading
        as="h1"
        className="text-[26px] leading-tight font-extrabold"
        style={{ fontFamily: "var(--vk-font-display)" }}
      >
        Daftar Akun Baru
      </ScrollWordHeading>
      <p className="mt-2 text-sm text-[var(--vk-color-muted)]">
        Buat akun gratis untuk mengakses editor watermark gambar dan video
        serta menyimpan preset pribadi Anda.
      </p>

      <div className="mt-5 grid gap-4">
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-sm"
        >
          <Check
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
            aria-hidden="true"
          />
          <div>
            <strong>Pendaftaran langsung menyiapkan ruang akun privat</strong>
            <p className="mt-0.5 text-xs text-[var(--vk-color-muted)]">
              Profil, pengaturan default watermark, dan kuota penyimpanan
              pribadi {quotaMb} MB aktif otomatis setelah registrasi.
            </p>
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 p-3.5 text-sm text-[var(--vk-color-danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <SakugaButton
            variant="secondary"
            fullWidth
            disabled={isSubmitting || isGoogleLoading || !googleOAuthEnabled}
            onClick={handleGoogleRegister}
          >
            <span className="inline-flex items-center justify-center gap-2">
              <Chrome className="h-4 w-4" aria-hidden="true" />
              <span>
                {isGoogleLoading
                  ? "Menghubungkan Google..."
                  : "Daftar dengan Google"}
              </span>
            </span>
          </SakugaButton>
          {!googleOAuthEnabled ? (
            <p className="text-xs text-[var(--vk-color-muted)]">
              {GOOGLE_OAUTH_UNCONFIGURED_NOTICE}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-3 text-xs font-bold text-[var(--vk-color-muted)]">
          <span className="h-0.5 flex-1 bg-[var(--vk-color-border)]/20" />
          <span>atau daftar dengan email</span>
          <span className="h-0.5 flex-1 bg-[var(--vk-color-border)]/20" />
        </div>

        <form onSubmit={handleRegister} noValidate className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="reg-name" className="text-sm font-bold">
              Nama Lengkap / Nama Studio
            </label>
            <input
              id="reg-name"
              name="display_name"
              type="text"
              autoComplete="name"
              className="cel-input"
              placeholder="Rina Studio Foto"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              minLength={2}
              maxLength={80}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="reg-email" className="text-sm font-bold">
              Alamat Email
            </label>
            <input
              id="reg-email"
              name="email"
              type="email"
              autoComplete="email"
              className="cel-input"
              placeholder="rina@studiokreatif.id"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="reg-password" className="text-sm font-bold">
              Kata Sandi
            </label>
            <input
              id="reg-password"
              name="password"
              type="password"
              autoComplete="new-password"
              className="cel-input"
              placeholder="Minimal 8 karakter"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
              disabled={isSubmitting}
            />
            <span className="text-xs text-[var(--vk-color-muted)]">
              Gunakan minimal 8 karakter campuran huruf dan angka.
            </span>
          </div>

          <SakugaButton
            ref={submitBtnRef}
            type="submit"
            variant="primary"
            fullWidth
            disabled={isSubmitting || isGoogleLoading}
          >
            {isSubmitting
              ? "Menyiapkan Akun..."
              : "Buat Akun & Buka Editor"}
          </SakugaButton>
        </form>

        {isSubmitting || isGoogleLoading ? (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3 text-xs font-semibold text-[var(--vk-color-text)]"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>
              Membuat akun serta menyiapkan profil &amp; pengaturan default...
            </span>
          </div>
        ) : null}

        <hr className="border-t-2 border-[var(--vk-color-border)]/15" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-[var(--vk-color-muted)]">
            Sudah memiliki akun terdaftar?
          </span>
          <Link
            href={`/login?next=${encodeURIComponent(nextPath)}`}
            className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-4 text-sm font-bold text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)]"
          >
            Masuk ke Akun
          </Link>
        </div>
      </div>
    </AuthPageShell>
  );
}
