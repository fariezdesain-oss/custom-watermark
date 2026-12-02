# custom-watermark

**Watermark Studio** adalah aplikasi web editor watermark gambar dan video berbasis Next.js (App Router) dengan pemrosesan media 100% client-side, autentikasi Better Auth + Google OAuth, dan database Neon Serverless PostgreSQL + Drizzle ORM.

## Stack Utama
- **Frontend & BFF**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, GSAP + ScrollTrigger, Framer Motion, Lenis, Lucide React
- **Kontrol UI**: Sakuga VFX (`public/button.js`, `public/slider.js`, `public/toggle.js`)
- **Media Client-Side**: HTML5 Canvas API (JPG, PNG, WebP) dan FFmpeg.wasm self-hosted (`/public/vendor/ffmpeg/`)
- **Autentikasi & Database**: Better Auth (`drizzleAdapter` + Google OAuth), Neon Serverless PostgreSQL, Drizzle ORM

## Menjalankan Secara Lokal
1. Salin `.env.example` menjadi `.env.local` dan lengkapi variabel lingkungan (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, serta opsional `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, dan `S3_*`).
2. Terapkan migrasi skema database:
   ```bash
   npx drizzle-kit migrate
   ```
3. Jalankan server development:
   ```bash
   npm run dev
   ```

## Skrip Verifikasi
- `npm run typecheck`
- `npm run lint`
- `npm run test`
- `npm run build`
- `npm run test:e2e`
