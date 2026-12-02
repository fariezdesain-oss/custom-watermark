"use client";

import Link from "next/link";
import { Check, Moon, Sparkles, Star, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { CelMotionCard } from "@/components/motion/CelMotionCard";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import { useStudioTheme } from "@/lib/theme";

export interface AuthPageShellProps {
  children: ReactNode;
  asideHeading: string;
  asideSummary: string;
  asideCtaHref: string;
  asideCtaLabel: string;
  asideBody?: ReactNode;
}

/**
 * Shared cel-shaded container for `/login` and `/register` pages without Guest Mode.
 */
export function AuthPageShell({
  children,
  asideHeading,
  asideSummary,
  asideCtaHref,
  asideCtaLabel,
  asideBody,
}: AuthPageShellProps) {
  const { theme, toggleLightDark } = useStudioTheme();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)]/95 shadow-[0_4px_0_rgba(184,179,255,0.45)] backdrop-blur-sm">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 text-base font-extrabold tracking-tight text-[var(--vk-color-text)] no-underline"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[3px_3px_0_#FF5FA8]"
            >
              <Sparkles className="h-4 w-4" strokeWidth={2.3} />
            </span>
            <span style={{ fontFamily: "var(--vk-font-display)" }}>
              Watermark Studio
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 text-xs font-bold text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)] sm:px-3.5 sm:text-sm"
            >
              <span className="sm:hidden">Beranda</span>
              <span className="hidden sm:inline">Kembali ke Beranda</span>
            </Link>
            <button
              type="button"
              onClick={toggleLightDark}
              aria-label="Ganti tema terang atau gelap"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 text-xs font-bold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Tema</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,460px)_minmax(0,360px)] lg:justify-center">
          <CelMotionCard as="section" immediate className="p-6 sm:p-7">
            {children}
          </CelMotionCard>

          <CelMotionCard
            as="aside"
            variant="subtle"
            immediate
            delay={0.08}
            ariaLabel="Informasi akun dan proteksi akses"
            className="grid gap-4 p-6"
          >
            <ScrollWordHeading as="h2" className="text-lg font-extrabold">
              {asideHeading}
            </ScrollWordHeading>
            <p className="text-sm text-[var(--vk-color-muted)]">
              {asideSummary}
            </p>
            {asideBody ?? (
              <ul className="grid gap-3 text-sm text-[var(--vk-color-muted)]">
                <li className="flex items-start gap-2.5">
                  <Star
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sk-acc)]"
                    aria-hidden="true"
                  />
                  <span>
                    Simpan hingga 20 preset watermark PNG transparan untuk
                    dipakai sekali klik di gambar dan video.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sk-pri)]"
                    aria-hidden="true"
                  />
                  <span>
                    Kuota penyimpanan privat 250 MB dengan unduhan ulang signed
                    URL selama 30 hari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
                    aria-hidden="true"
                  />
                  <span>
                    Media sumber gambar hingga 100 MB dan video MP4 tetap diproses
                    100% lokal di browser.
                  </span>
                </li>
              </ul>
            )}
            <Link
              href={asideCtaHref}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border-[3px] border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-4 py-2.5 text-sm font-extrabold text-[var(--vk-color-text)] no-underline shadow-[4px_5px_0_var(--sk-acc)] transition-transform hover:-translate-y-0.5"
            >
              {asideCtaLabel}
            </Link>
          </CelMotionCard>
        </div>
      </main>

      <footer className="border-t-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] py-5 text-sm text-[var(--vk-color-muted)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <span>
            Watermark Studio · Efek Tombol Sakuga VFX · Better Auth &amp; Neon
            PostgreSQL
          </span>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center px-2 font-semibold text-[var(--vk-color-text)] no-underline hover:underline"
          >
            Beranda
          </Link>
        </div>
      </footer>
    </div>
  );
}
