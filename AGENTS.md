# AGENTS.md — Panduan Kerja Agen & Arsitektur Kode

Dokumen ini menjadi panduan utama bagi agen AI dan pengembang saat membangun atau memodifikasi aplikasi **Custom Watermark Web App**.

## 1. Pemisahan Arsitektur (Data Plane vs Control Plane)

Proyek ini memisahkan secara tegas **Data Plane (client-side)** dan **Control Plane (server-side)**:

- **Data Plane (`src/core/*`)**:
  - `src/core/watermark/`: `WatermarkLayoutEngine` (pure TypeScript tanpa DOM/browser side-effect untuk perhitungan geometri Single/Tiling dan konversi koordinat pointer).
  - `src/core/media/`: `CanvasWatermarkEngine` (HTML5 Canvas API untuk gambar `<= 100 MB` + thumbnail WebP) dan `FfmpegVideoEngine` (lazy-loader FFmpeg.wasm dari `/public/vendor/ffmpeg/` untuk video MP4).
  - **Aturan**: Media Sumber tidak boleh pernah diunggah ke server.

- **Control Plane (`src/server/*` dan `src/app/api/*`)**:
  - `src/server/auth/`: `AuthSessionService` (`@supabase/ssr`, `requireAuthenticatedUser()`, OAuth callback, logout local/global).
  - `src/server/storage/`: `StorageBrokerService` dengan seam `ObjectStorageAdapter` (Cloudflare R2 / Backblaze B2 S3-compatible atau fallback Supabase Storage) dan penegakan prefix `{folder}/{user_id}/{uuid}.{ext}`.
  - `src/server/quota/`: `QuotaAndRetentionService` (pengecekan kuota 250 MB / 20 preset dan cleanup retensi 30 hari).
  - **Aturan**: API tidak boleh mempercayai `user_id` dari payload/query klien. Seluruh `user_id` wajib diambil dari session Supabase terverifikasi.

- **Shared Contracts (`src/shared/*`)**:
  - Skema Zod bersama (`WatermarkConfigSchema`, kontrak request/response API, dan konstanta batas MVP) agar validasi klien dan server selalu konsisten.

## 2. Prinsip Desain Modul & Pengujian

1. **Deep Modules & Clean Seams**: Jaga antarmuka publik tetap ramping dan sembunyikan kompleksitas implementasi di dalam modul (`layout-engine`, `canvas-engine`, `ffmpeg-engine`, `storage-broker`).
2. **Ubiquitous Language**: Gunakan istilah domain baku dari `GLOSSARY.md` (`Media Sumber`, `Watermark Custom`, `Preset Watermark`, `Konfigurasi Watermark`, `Mode Single`, `Mode Tiling`, `Hasil Watermark`, `Mode Tamu`, `Kuota Penyimpanan`).
3. **Verifikasi Sebelum Klaim Selesai**:
   - Typecheck: `npm run typecheck` (`tsc --noEmit`)
   - Lint: `npm run lint`
   - Unit Test: `npm run test` (Vitest)
   - E2E Test: `npm run test:e2e` (Playwright)
4. **Keamanan & Privasi**:
   - Jangan pernah menyimpan rahasia/API key di kode atau repo.
   - Semua bucket storage bersifat privat; akses hanya lewat signed URL berumur pendek.
   - Aset `/public/vendor/ffmpeg/*` wajib di-host mandiri tanpa CDN eksternal.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
