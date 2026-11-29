import React from "react";
import { ArrowRight, Film, Image as ImageIcon, Lock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { NbBadge, NbCard, NbCardHead, NbLinkButton } from "@/components/ui";
import { StartFlowButton } from "./StartFlowButton";

export interface LandingContentProps {
  isAuthenticated?: boolean;
}

export function LandingContent({ isAuthenticated = false }: LandingContentProps) {
  return (
    <AppShell
      navItems={[
        { label: "Keunggulan", href: "#keunggulan" },
        { label: "Cara Kerja", href: "#cara-kerja" },
        { label: "Akun & Tamu", href: "#akses-akun" },
      ]}
      navLabel="Navigasi utama"
      actions={
        <>
          <NbLinkButton href="/register" variant="green" size="sm">
            Daftar
          </NbLinkButton>
          <StartFlowButton
            initialAuthenticated={isAuthenticated}
            variant="primary"
            size="sm"
          >
            Mulai
          </StartFlowButton>
        </>
      }
      footerLinks={[
        { label: "Masuk", href: "/login" },
        { label: "Daftar", href: "/register" },
        { label: "Editor Gambar", href: "/editor" },
        { label: "Editor Video", href: "/editor/video" },
        { label: "Preset Saya", href: "/presets" },
        { label: "Riwayat", href: "/history" },
        { label: "Pengaturan", href: "/settings" },
      ]}
    >
      <section className="cw-hero" aria-labelledby="judul-hero">
        <div className="cw-hero__copy">
          <h1 id="judul-hero">
            Pasang Watermark Custom ke Gambar dan Video Langsung di Browser
          </h1>
          <p className="cw-hero__lead">
            Tambahkan logo, tanda tangan, atau merek milik Anda ke foto hingga 100 MB lewat
            Canvas API dan video MP4 berdurasi penuh memakai FFmpeg.wasm tertanam. Semua
            proses berjalan lokal di perangkat PC maupun HP Android tanpa instalasi aplikasi
            tambahan.
          </p>
          <div className="nb-row">
            <StartFlowButton
              initialAuthenticated={isAuthenticated}
              variant="primary"
              size="lg"
            >
              <ArrowRight size={20} strokeWidth={2.5} aria-hidden="true" />
              <span>Mulai</span>
            </StartFlowButton>
            <NbLinkButton href="/editor?guest=1" variant="blue" size="lg">
              Coba Mode Tamu
            </NbLinkButton>
          </div>

          <div className="cw-hero__specs">
            <span className="cw-spec-chip cw-tint-blue">
              <ImageIcon size={18} strokeWidth={2.5} aria-hidden="true" />
              <span>Gambar: JPG, PNG, WebP (maks 100 MB)</span>
            </span>
            <span className="cw-spec-chip cw-tint-purple">
              <Film size={18} strokeWidth={2.5} aria-hidden="true" />
              <span>Video: MP4, WebM, MOV ke MP4</span>
            </span>
            <span className="cw-spec-chip cw-tint-green">
              <Lock size={18} strokeWidth={2.5} aria-hidden="true" />
              <span>Media Sumber tetap di perangkat</span>
            </span>
          </div>
        </div>

        <aside
          className="cw-preview-card"
          aria-label="Simulasi animasi antarmuka kanvas editor"
        >
          <div className="cw-preview-card__bar">
            <strong className="nb-display">Pratinjau Kanvas Editor</strong>
            <NbBadge variant="blue">Data contoh</NbBadge>
          </div>

          <div className="cw-checker p-3">
            <div className="cw-sim-canvas">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 420 260"
                width="420"
                height="260"
                role="img"
                aria-label="Simulasi Media Sumber memperagakan Mode Single dengan smart snap guides, resize, rotasi, serta Mode Tiling."
                style={{ display: "block", width: "100%", height: "100%" }}
              >
                <rect x="0" y="0" width="420" height="260" fill="#EBF3FF" />
                <path
                  d="M12 24V12h12M396 12h12v12M12 236v12h12M396 248h12v-12"
                  fill="none"
                  stroke="#161616"
                  strokeWidth="2"
                />
                <rect
                  x="28"
                  y="28"
                  width="160"
                  height="204"
                  fill="#FFFFFF"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <rect
                  x="44"
                  y="44"
                  width="128"
                  height="92"
                  fill="#6FA8FF"
                  stroke="#161616"
                  strokeWidth="2.5"
                />
                <line
                  x1="44"
                  y1="154"
                  x2="156"
                  y2="154"
                  stroke="#161616"
                  strokeWidth="4"
                />
                <line
                  x1="44"
                  y1="170"
                  x2="128"
                  y2="170"
                  stroke="#4F4B43"
                  strokeWidth="3"
                />
                <rect
                  x="206"
                  y="28"
                  width="186"
                  height="118"
                  fill="#FFFFFF"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <circle
                  cx="299"
                  cy="87"
                  r="34"
                  fill="#FF7AB6"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <rect
                  x="206"
                  y="162"
                  width="186"
                  height="70"
                  fill="#5EE0A0"
                  stroke="#161616"
                  strokeWidth="3"
                />
              </svg>

              <div className="cw-sim-guides" aria-hidden="true">
                <div className="cw-sim-guide-v" />
                <div className="cw-sim-guide-h" />
              </div>

              <div className="cw-sim-tiling" aria-hidden="true">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <span key={idx} className="cw-sim-tile">
                    LOGO TOKO
                  </span>
                ))}
              </div>

              <div className="cw-sim-wm" aria-hidden="true">
                <span>LOGO TOKO ANDA</span>
                <span className="cw-sim-handle cw-sim-handle--tl" />
                <span className="cw-sim-handle cw-sim-handle--tr" />
                <span className="cw-sim-handle cw-sim-handle--bl" />
                <span className="cw-sim-handle cw-sim-handle--br" />
              </div>

              <div className="cw-sim-cursor-track" aria-hidden="true">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  className="cw-sim-cursor-svg"
                  aria-hidden="true"
                >
                  <path d="M6 5l14 7.5-6 2.1L11.8 21z" fill="#161616" />
                  <path
                    d="M4 3l14 7.5-6 2.1L9.8 19z"
                    fill="#FFFFFF"
                    stroke="#161616"
                    strokeWidth="2.2"
                    strokeLinejoin="miter"
                  />
                </svg>
              </div>

              <div className="cw-sim-progress" aria-hidden="true">
                <div className="cw-sim-progress-fill" />
              </div>
            </div>
          </div>

          <div className="cw-sim-hud cw-tabular" aria-hidden="true">
            <div className="cw-sim-hud-item cw-sim-hud-item--1">
              <span>Mode Single · Kanan Bawah</span>
              <span>Ukuran 28% · Opacity 94%</span>
            </div>
            <div className="cw-sim-hud-item cw-sim-hud-item--2">
              <span>Snap Tengah · Rotasi -10 deg</span>
              <span>Ukuran 34% · Opacity 72%</span>
            </div>
            <div className="cw-sim-hud-item cw-sim-hud-item--3">
              <span>Mode Tiling · Pola Diagonal 3x3</span>
              <span>Jarak 24% · Opacity 85%</span>
            </div>
            <div className="cw-sim-hud-item cw-sim-hud-item--4">
              <span>Mode Single · Kiri Atas</span>
              <span>Ukuran 24% · Siap Export</span>
            </div>
          </div>
        </aside>
      </section>

      <section id="keunggulan" className="cw-sec" aria-labelledby="judul-keunggulan">
        <div className="cw-sec__head">
          <h2 id="judul-keunggulan">
            Alat Kerja Ringkas Tanpa Mengirim File Mentah ke Server
          </h2>
          <p>
            Dirancang untuk pelaku UMKM, fotografer, kreator konten, dan pengguna harian
            yang membutuhkan hasil cepat di desktop maupun HP Android.
          </p>
        </div>

        <div className="cw-asymmetric-benefits">
          <article className="cw-benefit-flagship cw-tint-green">
            <div>
              <NbBadge variant="green" className="mb-4">
                Privasi Utama
              </NbBadge>
              <h3 className="mb-3">
                Media Sumber Asli Tetap Berada di Perangkat Anda
              </h3>
              <p className="m-0">
                Canvas API dan FFmpeg.wasm menempelkan Watermark Custom langsung di memori
                browser. Foto produk atau rekaman video mentah tidak pernah diunggah ke server
                untuk diproses.
              </p>
            </div>
            <div className="nb-row mt-6">
              <NbLinkButton href="/editor" variant="blue">
                Buka Editor Gambar
              </NbLinkButton>
              <NbLinkButton href="/editor/video" variant="purple">
                Buka Editor Video
              </NbLinkButton>
            </div>
          </article>

          <div className="cw-benefit-stack">
            <NbCard as="article" tint="blue">
              <div className="nb-row mb-2 justify-between">
                <h3 className="m-0">Tanpa Install Aplikasi atau Plugin</h3>
                <NbBadge variant="blue">Lokal</NbBadge>
              </div>
              <p className="m-0">
                Semua pustaka pemrosesan video (<code>/vendor/ffmpeg/</code>) dimuat mandiri
                dari domain aplikasi, bukan dari pihak ketiga, serta mendukung instalasi PWA.
              </p>
            </NbCard>

            <NbCard as="article" tint="pink">
              <div className="nb-row mb-2 justify-between">
                <h3 className="m-0">Mode Single dan Mode Tiling Fleksibel</h3>
                <NbBadge variant="pink">Presisi</NbBadge>
              </div>
              <p className="m-0">
                Geser langsung di pratinjau untuk satu watermark rapi atau nyalakan pola
                berulang di seluruh bidang dengan kontrol margin, ukuran persen, opacity, dan
                rotasi.
              </p>
            </NbCard>

            <NbCard as="article" tint="purple">
              <div className="nb-row mb-2 justify-between">
                <h3 className="m-0">Gratis Tanpa Watermark Iklan</h3>
                <NbBadge variant="purple">Bersih</NbBadge>
              </div>
              <p className="m-0">
                Hasil Watermark gambar (JPG, PNG, WebP) maupun video MP4 diekspor bersih hanya
                dengan Watermark Custom milik Anda.
              </p>
            </NbCard>
          </div>
        </div>
      </section>

      <section id="cara-kerja" className="cw-sec" aria-labelledby="judul-cara-kerja">
        <div className="cw-sec__head">
          <h2 id="judul-cara-kerja">Empat Tahap dari Unggah hingga Unduh Hasil</h2>
          <p>
            Alur disusun agar pengaturan di pratinjau cocok dengan hasil ekspor resolusi
            penuh.
          </p>
        </div>

        <div className="cw-step-strip">
          <article className="cw-step-item">
            <span className="cw-step-num" style={{ background: "var(--nb-blue)" }}>
              01
            </span>
            <h3 className="mb-1 text-lg">Pilih Media Sumber</h3>
            <p className="m-0">
              Unggah foto JPG, PNG, WebP hingga 100 MB atau pilih video lokal MP4, WebM, MOV
              langsung dari perangkat.
            </p>
          </article>
          <article className="cw-step-item">
            <span className="cw-step-num" style={{ background: "var(--nb-purple)" }}>
              02
            </span>
            <h3 className="mb-1 text-lg">Pasang Watermark Custom</h3>
            <p className="m-0">
              Unggah file PNG transparan, JPG, atau WebP milik sendiri, atau pilih satu klik
              dari Preset Watermark akun.
            </p>
          </article>
          <article className="cw-step-item">
            <span className="cw-step-num" style={{ background: "var(--nb-pink)" }}>
              03
            </span>
            <h3 className="mb-1 text-lg">Atur Posisi &amp; Mode</h3>
            <p className="m-0">
              Geser dan ubah ukuran langsung di pratinjau, pilih 5 preset posisi, atau
              aktifkan Mode Tiling beserta rotasi.
            </p>
          </article>
          <article className="cw-step-item">
            <span className="cw-step-num" style={{ background: "var(--nb-green)" }}>
              04
            </span>
            <h3 className="mb-1 text-lg">Export &amp; Simpan Opsional</h3>
            <p className="m-0">
              Unduh langsung sebagai JPG, PNG, WebP, atau MP4. Pengguna login dapat menyimpan
              Hasil Watermark selama 30 hari.
            </p>
          </article>
        </div>
      </section>

      <section id="akses-akun" className="cw-sec" aria-labelledby="judul-akses">
        <div className="cw-sec__head">
          <h2 id="judul-akses">Gunakan Akun Gratis atau Langsung Coba Mode Tamu</h2>
          <p>
            Anda dapat mengekspor media secara penuh tanpa akun, atau mendaftar untuk menyimpan
            preset dan riwayat hasil.
          </p>
        </div>

        <div className="cw-split-cta">
          <NbCard as="article">
            <NbCardHead tone="green">Akun Gratis (Terisolasi Per Pengguna)</NbCardHead>
            <p>
              Cocok untuk pemakaian rutin yang membutuhkan Preset Watermark siap pakai dan
              penyimpanan riwayat pribadi.
            </p>
            <ul className="cw-list-clean cw-tabular">
              <li>Hingga 20 Preset Watermark (maks 10 MB per file)</li>
              <li>Kuota Penyimpanan privat 250 MB per akun</li>
              <li>Masa simpan Hasil Watermark otomatis 30 hari</li>
              <li>Konfigurasi Watermark default dimuat otomatis saat membuka editor</li>
            </ul>
            <div className="nb-row">
              <NbLinkButton href="/register" variant="green">
                Daftar Akun Baru
              </NbLinkButton>
              <NbLinkButton href="/login" variant="white">
                Masuk Akun
              </NbLinkButton>
            </div>
          </NbCard>

          <NbCard as="article" tint="blue">
            <NbCardHead tone="blue">Mode Tamu Tanpa Login</NbCardHead>
            <p>
              Butuh menempelkan watermark satu kali tanpa membuat akun? Masuk ke editor sebagai
              tamu untuk memproses gambar dan video lalu mengunduh hasilnya langsung.
            </p>
            <p className="text-[var(--vk-color-muted)]">
              Simpan Preset Watermark dan Riwayat Hasil terkunci di Mode Tamu dan akan
              menawarkan pendaftaran kapan saja Anda membutuhkannya.
            </p>
            <NbLinkButton href="/editor?guest=1" variant="blue">
              Lanjut sebagai Tamu
            </NbLinkButton>
          </NbCard>
        </div>

        <div className="cw-state-box mt-6" data-state="success">
          <strong>
            Status Mesin Browser: Siap Digunakan (Canvas API &amp; PWA Ready)
          </strong>
          <span>
            Aplikasi web ini dapat diinstal ke layar utama HP Android maupun desktop melalui
            browser modern tanpa instalasi plugin tambahan.
          </span>
        </div>
      </section>
    </AppShell>
  );
}

