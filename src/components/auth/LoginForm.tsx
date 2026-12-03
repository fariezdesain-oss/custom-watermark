"use client";

import { useRouter } from "next/navigation";
import { CelPressLink } from "@/components/sakuga/CelPressLink";
import { AlertCircle, Chrome, Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import {
  SakugaButton,
  type SakugaButtonHandle,
} from "@/components/sakuga/SakugaButton";
import { authClient } from "@/server/auth/auth-client";
import { AuthPageShell } from "./AuthPageShell";
import {
  formatSocialAuthError,
  GOOGLE_OAUTH_UNCONFIGURED_NOTICE,
} from "./google-auth-helper";

const clientLoginSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter."),
});

export interface LoginFormProps {
  nextPath: string;
  redirectReason?: string | null;
  oauthError?: string | null;
  googleOAuthEnabled?: boolean;
}

/**
 * Interactive login form supporting Email/Password and Google OAuth without Guest Mode.
 */
export function LoginForm({
  nextPath,
  redirectReason,
  oauthError,
  googleOAuthEnabled = true,
}: LoginFormProps) {
  const router = useRouter();
  const submitBtnRef = useRef<SakugaButtonHandle | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    oauthError
      ? formatSocialAuthError(
          oauthError,
          "Masuk dengan Google gagal atau dibatalkan.",
        )
      : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const handleEmailLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = clientLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Periksa kembali email dan kata sandi Anda.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setErrorMessage(
          payload?.error?.message ?? "Email atau kata sandi tidak sesuai.",
        );
        return;
      }

      submitBtnRef.current?.done(1.4);
      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMessage(
        "Koneksi ke server gagal. Periksa jaringan Anda dan coba kembali.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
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
        errorCallbackURL: `/login?next=${encodeURIComponent(nextPath)}`,
      });
      if (result?.error) {
        setErrorMessage(
          formatSocialAuthError(
            result.error.message,
            "Masuk dengan Google belum tersedia atau dibatalkan.",
          ),
        );
      }
    } catch {
      setErrorMessage(
        "Gagal memulai login Google. Pastikan konfigurasi OAuth tersedia atau gunakan Email.",
      );
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <AuthPageShell
      asideHeading="Mengapa wajib masuk akun?"
      asideSummary="Semua preset logo watermark, pengaturan posisi default, dan riwayat hasil disimpan terisolasi per akun sehingga tidak bercampur dengan pengguna lain."
      asideCtaHref={`/register?next=${encodeURIComponent(nextPath)}`}
      asideCtaLabel="Buat Akun Gratis Sekarang"
    >
      <ScrollWordHeading
        as="h1"
        className="text-[26px] leading-tight font-extrabold"
        style={{ fontFamily: "var(--vk-font-display)" }}
      >
        Masuk ke Watermark Studio
      </ScrollWordHeading>
      <p className="mt-2 text-sm text-[var(--vk-color-muted)]">
        Gunakan akun Anda untuk membuka editor watermark gambar dan video,
        preset tersimpan, serta riwayat hasil.
      </p>

      <div className="mt-5 grid gap-4">
        {redirectReason ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-sm"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sk-acc)]"
              aria-hidden="true"
            />
            <div>
              <strong>Akses editor membutuhkan akun aktif</strong>
              <p className="mt-0.5 text-xs text-[var(--vk-color-muted)]">
                Silakan masuk terlebih dahulu sebelum membuka {redirectReason}.
              </p>
            </div>
          </div>
        ) : null}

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
            onClick={handleGoogleLogin}
          >
            <span className="inline-flex items-center justify-center gap-2">
              <Chrome className="h-4 w-4" aria-hidden="true" />
              <span>
                {isGoogleLoading ? "Menghubungkan Google..." : "Masuk dengan Google"}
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
          <span>atau masuk dengan email</span>
          <span className="h-0.5 flex-1 bg-[var(--vk-color-border)]/20" />
        </div>

        <form onSubmit={handleEmailLogin} noValidate className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="login-email" className="text-sm font-bold">
              Alamat Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              className="cel-input"
              placeholder="nama@tokokreatif.id"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="login-password" className="text-sm font-bold">
              Kata Sandi
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              className="cel-input"
              placeholder="Minimal 8 karakter"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
              disabled={isSubmitting}
            />
          </div>

          <SakugaButton
            ref={submitBtnRef}
            type="submit"
            variant="primary"
            fullWidth
            disabled={isSubmitting || isGoogleLoading}
          >
            {isSubmitting ? "Memproses Masuk..." : "Masuk ke Editor"}
          </SakugaButton>
        </form>

        {isSubmitting || isGoogleLoading ? (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3 text-xs font-semibold text-[var(--vk-color-text)]"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>
              Memverifikasi session akun di server sebelum memuat pengaturan
              default editor.
            </span>
          </div>
        ) : null}

        <hr className="border-t-2 border-[var(--vk-color-border)]/15" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-[var(--vk-color-muted)]">
            Belum punya akun Watermark Studio?
          </span>
          <CelPressLink
            href={`/register?next=${encodeURIComponent(nextPath)}`}
            variant="surface-alt"
            className="px-4 text-sm"
          >
            Daftar Akun Baru
          </CelPressLink>
        </div>
      </div>
    </AuthPageShell>
  );
}
