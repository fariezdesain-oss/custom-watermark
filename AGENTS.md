# AGENTS.md - Panduan Agen & Developer

Dokumen ini menjadi acuan kerja bagi agen AI dan developer pada proyek **Watermark Studio** (aplikasi web Custom Watermark berbasis Next.js App Router).

## 1. Stack Resmi
- **Frontend & BFF**: Next.js (App Router) + React 19 + TypeScript strict + Tailwind CSS v4 + Framer Motion + Lucide React + Zod.
- **Pemrosesan Media Client-Side**:
  - Gambar (<= 100 MB): HTML5 Canvas API bawaan browser (JPG, PNG, WebP) + pembuatan thumbnail WebP <= 400px.
  - Video (MP4 durasi penuh): FFmpeg.wasm self-hosted di `/public/vendor/ffmpeg/` (lazy-load + Cache Storage; dilarang memuat dari CDN luar).
- **Auth & Database**: Better Auth (`better-auth` + `drizzleAdapter` + `nextCookies`) + Neon Serverless PostgreSQL (`@neondatabase/serverless`) + Drizzle ORM (`drizzle-orm`, `drizzle-kit`).
- **Storage Privat**: Object storage S3-compatible (Cloudflare R2 / Backblaze B2) dengan prefix ketat `{folder}/{userId}/{uuid}.{ext}` dan signed URL berumur pendek (5-15 menit).

## 2. Aturan Arsitektur & Keamanan
1. **Tanpa Mode Tamu**: Rute `/editor`, `/editor/video`, `/presets`, `/history`, dan `/settings` wajib terautentikasi melalui `src/proxy.ts` dan verifikasi server `requireAuthenticatedUser()`. Dilarang menyediakan bypass `?guest=1` atau alur anonim.
2. **Isolasi Multi-Tenant**: Seluruh endpoint privat wajib mengambil `userId` eksklusif dari session Better Auth terverifikasi, mengabaikan `user_id` dari payload/query klien, dan menyaring setiap query Drizzle dengan `eq(table.userId, userId)`.
3. **Privasi Media Sumber**: File media sumber tidak boleh dikirim ke server.
4. **Domain Modeling & Deep Modules**: Rujuk `GLOSSARY.md` untuk penamaan istilah domain dan `docs/adr/ADR-001.md` untuk keputusan arsitektur. Pisahkan logika inti (`src/core/`) dan layanan server (`src/server/`) di balik antarmuka yang ramping dan mudah diuji.

## 3. Arah Visual & Kontrol Sakuga VFX (`DESIGN.md`)
- **Tema Halaman**: Anime Cel-Shaded Studio (`#FFF8F3` warm cream + halftone tipis, `#1D1A4A` ink border, `#FF5FA8` sakura pink, `#8F8DF7` periwinkle, `#B8B3FF` lavender shadow) dengan dukungan Tema Terang, Gelap, dan Ikuti Sistem (`user_settings.theme` + `localStorage`).
- **Kontrol Sakuga VFX (`public/button.js` & `public/slider.js`)**:
  - Salin utuh `button.js` dan `slider.js` tanpa memodifikasi isi atau memecah file, lalu muat lewat tag `<script defer>` biasa (bukan `type="module"`).
  - Jangan ubah kode efek animasi di dalam `button.js` atau `slider.js`; atur warna melalui token `--sk-*` dan lebar slider via `--sk-slider-width`.
  - Hormati `prefers-reduced-motion: reduce`, jaga aksesibilitas keyboard (`:focus-visible`, `Tab`, panah, `Escape` untuk modal), serta dilarang memakai karakter em dash (`\u2014`) di teks antarmuka.

## 4. Verifikasi Proyek
Jalankan perintah berikut setiap kali menyelesaikan perubahan:
- `npm run typecheck` (`tsc --noEmit`)
- `npm run lint` (`eslint .`)
- `npm run test` (`vitest run`)
- `npm run build` (`next build`)
- `npm run test:e2e` (`playwright test`, bila pengujian E2E aktif)
