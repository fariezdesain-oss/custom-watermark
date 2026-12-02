"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookmarkCheck,
  Check,
  MonitorSmartphone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { CelMotionCard } from "@/components/motion/CelMotionCard";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import { HeroMotionGraphCard } from "./HeroMotionGraphCard";
import { SakugaButton } from "@/components/sakuga/SakugaButton";
import { SakugaThemeToggle } from "@/components/sakuga/SakugaToggle";
import { MAX_IMAGE_UPLOAD_BYTES, MAX_PRESET_COUNT, RESULT_RETENTION_DAYS, USER_STORAGE_QUOTA_BYTES } from "@/core/constants";

export interface LandingViewProps {
  isAuthenticated: boolean;
}

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Masuk atau Daftar",
    desc: "Klik tombol Mulai menuju halaman Masuk, atau buat akun baru lewat email maupun Google agar preset dan riwayat tersimpan rapi.",
  },
  {
    num: "02",
    title: "Pilih Media & Logo",
    desc: "Muat gambar hingga 100 MB atau video lokal dari perangkat, lalu unggah watermark PNG transparan atau pilih preset tersimpan.",
  },
  {
    num: "03",
    title: "Atur di Pratinjau",
    desc: "Geser dan ubah ukuran watermark langsung di kanvas. Pilih Mode Single agar tetap estetik atau Mode Tiling untuk pola penuh.",
  },
  {
    num: "04",
    title: "Export & Simpan",
    desc: "Unduh hasil JPG, PNG, WebP, atau video MP4 durasi penuh langsung ke perangkat, dan simpan ke riwayat akun selama 30 hari.",
  },
] as const;

const CAPABILITIES = [
  {
    title: "Privasi File Sumber Terjaga",
    desc: "Canvas API dan FFmpeg.wasm tertanam memproses gambar dan video langsung di browser tanpa mengirim media mentah ke server.",
    icon: ShieldCheck,
  },
  {
    title: "Tanpa Instalasi Aplikasi atau Plugin",
    desc: "Seluruh mesin pemrosesan sudah dibundel di domain aplikasi (/vendor/ffmpeg/) dan mendukung instalasi sebagai PWA.",
    icon: MonitorSmartphone,
  },
  {
    title: "Preset Sekali Klik & Pengaturan Default",
    desc: "Simpan logo watermark privat hingga 20 preset dan muat otomatis posisi, ukuran, serta opacity bawaan akun Anda.",
    icon: BookmarkCheck,
  },
] as const;

/**
 * Interactive Anime Cel-Shaded Landing View matching DesignKit `landing` (v6).
 */
export function LandingView({ isAuthenticated }: LandingViewProps) {
  const router = useRouter();

  const maxUploadMb = Math.round(MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024));
  const quotaMb = Math.round(USER_STORAGE_QUOTA_BYTES / (1024 * 1024));
  const startHref = isAuthenticated ? "/editor" : "/login";

  const handleStart = () => {
    router.push(startHref);
  };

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

          <nav
            aria-label="Navigasi landing"
            className="hidden items-center gap-2 md:flex"
          >
            <a
              href="#alur-kerja"
              className="inline-flex min-h-11 items-center rounded-xl border-2 border-transparent px-3 py-1.5 text-sm font-semibold text-[var(--vk-color-muted)] no-underline transition-colors hover:border-[var(--vk-color-border)] hover:bg-[var(--vk-color-surface-alt)] hover:text-[var(--vk-color-text)]"
            >
              Cara Kerja
            </a>
            <a
              href="#spesifikasi"
              className="inline-flex min-h-11 items-center rounded-xl border-2 border-transparent px-3 py-1.5 text-sm font-semibold text-[var(--vk-color-muted)] no-underline transition-colors hover:border-[var(--vk-color-border)] hover:bg-[var(--vk-color-surface-alt)] hover:text-[var(--vk-color-text)]"
            >
              Kemampuan
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <SakugaThemeToggle size="compact" />

            <Link
              href={isAuthenticated ? "/editor" : "/login"}
              className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 text-sm font-bold text-[var(--vk-color-text)] no-underline shadow-[3px_4px_0_var(--sk-soft)] transition-transform hover:-translate-y-0.5 sm:px-4"
            >
              {isAuthenticated ? "Buka Editor" : "Masuk"}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="border-b-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)]/30 py-10 sm:py-14">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <ScrollWordHeading
                as="h1"
                className="max-w-[18ch] text-[clamp(2rem,4vw,2.75rem)] leading-[1.12] font-extrabold tracking-tight"
                style={{ fontFamily: "var(--vk-font-display)" }}
              >
                Pasang watermark custom gambar dan video langsung di browser
              </ScrollWordHeading>

              <p className="mt-4 max-w-[56ch] text-base leading-relaxed text-[var(--vk-color-muted)]">
                Unggah logo atau tanda tangan PNG transparan milik Anda sendiri,
                atur posisi single atau pola tiling lewat pratinjau cel-shaded
                interaktif, lalu ekspor gambar hingga {maxUploadMb} MB atau
                video MP4 durasi penuh tanpa instalasi tambahan.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <SakugaButton
                  id="landing-start-cta"
                  variant="primary"
                  onClick={handleStart}
                >
                  Mulai
                </SakugaButton>

                <SakugaButton
                  variant="secondary"
                  onClick={() => router.push("/register")}
                >
                  Daftar Akun Baru
                </SakugaButton>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[var(--vk-color-muted)]">
                <span>Belum punya akun?</span>
                <Link
                  href="/register"
                  className="inline-flex min-h-11 items-center font-bold text-[var(--vk-color-text)] underline decoration-[var(--sk-acc)] decoration-2 underline-offset-4"
                >
                  Daftar gratis di sini
                </Link>
              </div>

              <div className="mt-5 inline-flex items-center gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3.5 py-2 text-xs font-semibold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] sm:text-sm">
                <Check
                  className="h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
                  aria-hidden="true"
                />
                <span>
                  Pemrosesan berjalan lokal di browser. File sumber tidak
                  dikirim ke server.
                </span>
              </div>
            </div>

            <HeroMotionGraphCard />
          </div>
        </section>

        <section id="alur-kerja" className="py-12">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <ScrollWordHeading
                  as="h2"
                  className="text-2xl font-extrabold"
                >
                  Alur kerja empat langkah yang ringkas
                </ScrollWordHeading>
                <p className="mt-1.5 max-w-[65ch] text-sm text-[var(--vk-color-muted)]">
                  Masuk ke akun Anda untuk membuka editor gambar dan video,
                  menyimpan preset logo, serta mengakses riwayat hasil.
                </p>
              </div>
              <SakugaButton
                variant="secondary"
                onClick={() => router.push(startHref)}
              >
                {isAuthenticated ? "Lanjut ke Editor" : "Masuk ke Akun"}
              </SakugaButton>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((step, index) => (
                <CelMotionCard
                  key={step.num}
                  as="article"
                  delay={index * 0.06}
                  className="p-5"
                >
                  <span className="cel-mono mb-3 inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[var(--vk-color-border)] bg-[#FFE4F1] text-xs font-extrabold text-[#1D1A4A] shadow-[2px_2px_0_#FF5FA8]">
                    {step.num}
                  </span>
                  <ScrollWordHeading
                    as="h3"
                    className="text-base font-extrabold"
                    delay={index * 0.04}
                  >
                    {step.title}
                  </ScrollWordHeading>
                  <p className="mt-2 text-sm text-[var(--vk-color-muted)]">
                    {step.desc}
                  </p>
                </CelMotionCard>
              ))}
            </div>
          </div>
        </section>

        <section id="spesifikasi" className="pb-14 pt-3">
          <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 sm:px-6 lg:grid-cols-2">
            <CelMotionCard className="p-6">
              <ScrollWordHeading as="h2" className="mb-4 text-2xl font-extrabold">
                Dirancang untuk browser PC dan HP Android
              </ScrollWordHeading>
              <ul className="grid gap-4">
                {CAPABILITIES.map((cap) => {
                  const Icon = cap.icon;
                  return (
                    <li
                      key={cap.title}
                      className="flex items-start gap-3 border-b border-[var(--vk-color-border)]/20 pb-4 last:border-b-0 last:pb-0"
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)] shadow-[2px_2px_0_var(--sk-soft)]"
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <strong className="text-sm font-bold">
                          {cap.title}
                        </strong>
                        <p className="mt-1 text-sm text-[var(--vk-color-muted)]">
                          {cap.desc}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CelMotionCard>

            <CelMotionCard variant="subtle" delay={0.08} className="p-6">
              <ScrollWordHeading as="h2" className="text-2xl font-extrabold">
                Gratis 100% tanpa watermark iklan
              </ScrollWordHeading>
              <p className="mt-2 mb-5 text-sm text-[var(--vk-color-muted)]">
                Setiap akun mendapatkan ruang penyimpanan privat terisolasi
                untuk preset dan riwayat hasil dengan batas kuota yang
                transparan.
              </p>

              <div className="mb-5 grid gap-3">
                <div className="flex items-center justify-between rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-2.5 text-sm">
                  <span>Batas upload gambar editor</span>
                  <strong className="cel-mono">{maxUploadMb} MB / file</strong>
                </div>
                <div className="flex items-center justify-between rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-2.5 text-sm">
                  <span>Kuota simpan privat akun</span>
                  <strong className="cel-mono">
                    {quotaMb} MB / {MAX_PRESET_COUNT} preset
                  </strong>
                </div>
                <div className="flex items-center justify-between rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-2.5 text-sm">
                  <span>Masa simpan riwayat hasil</span>
                  <strong className="cel-mono">
                    {RESULT_RETENTION_DAYS} hari otomatis
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <SakugaButton
                  variant="primary"
                  onClick={() => router.push(startHref)}
                >
                  {isAuthenticated ? "Buka Editor" : "Masuk ke Editor"}
                </SakugaButton>
                <SakugaButton
                  variant="secondary"
                  onClick={() => router.push("/register")}
                >
                  Buat Akun Baru
                </SakugaButton>
              </div>
            </CelMotionCard>
          </div>
        </section>
      </main>

      <footer className="border-t-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] py-5 text-sm text-[var(--vk-color-muted)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <span>
            Watermark Studio · Efek Tombol Sakuga VFX · Client-Side &amp; PWA
          </span>
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center px-2 font-semibold text-[var(--vk-color-text)] no-underline hover:underline"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-11 items-center px-2 font-semibold text-[var(--vk-color-text)] no-underline hover:underline"
            >
              Daftar
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
