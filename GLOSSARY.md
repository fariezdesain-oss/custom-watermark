# Glosarium Domain (Ubiquitous Language)

Gunakan istilah baku berikut secara konsisten di kode, skema database, API, pengujian, dan antarmuka pengguna **Watermark Studio**.

| Istilah Baku | Definisi |
| :--- | :--- |
| **Media Sumber** | File gambar (hingga 100 MB, JPG/PNG/WebP) atau video lokal (MP4/WebM/MOV) milik pengguna yang akan diberi watermark. Tidak pernah diunggah ke server pemrosesan. |
| **Watermark Custom** | Aset watermark milik pengguna yang ditempelkan di atas Media Sumber, bersumber dari unggahan gambar (PNG transparan, JPG, atau WebP; maks 10 MB), **Tulisan** (teks dengan gaya font dan warna solid/gradasi), atau **Tanda Tangan** (goresan asli/penyesuaian gaya atau font tanda tangan dengan warna solid/gradasi) yang dirasterisasi menjadi PNG transparan lokal di browser. |
| **Preset Watermark** | File Watermark Custom beserta metadata dimensinya yang disimpan ke akun pengguna (`inline_data` pada Neon PostgreSQL via `/api/watermarks/[id]/file` atau `watermarks/{user_id}/{uuid}.{ext}` di object storage privat S3/R2) agar dapat dipakai ulang sekali klik di Editor maupun halaman Preset Saya. |
| **Konfigurasi Watermark** | Kumpulan parameter visual watermark: mode (`single` atau `tiling`), preset posisi atau koordinat normalisasi `(x, y)`, ukuran `%` lebar media (`5%` sampai `100%`), opacity (`0%` sampai `100%`), margin tepi (`0%` sampai `20%`), rotasi (`-180` sampai `180` derajat), dan jarak tiling (`5%` sampai `100%`). |
| **Mode Single** | Penempatan satu instance Watermark Custom pada posisi tertentu (via 5 preset posisi atau geser manual `custom`) agar media tetap bersih dan estetik. |
| **Mode Tiling** | Penempatan Watermark Custom secara berulang membentuk pola grid/diagonal di seluruh permukaan gambar atau video. |
| **Hasil Watermark** | File gambar (`jpg`, `png`, `webp`) atau video (`mp4`) keluaran proses browser yang langsung diunduh secara lokal ke perangkat pengguna. |
| **Akun Terautentikasi** | Pengguna yang masuk via Email/Password atau Google OAuth memakai Better Auth (`user` + `session` di Neon Serverless PostgreSQL). Seluruh rute editor, preset, dan pengaturan mewajibkan akun login (tanpa Mode Tamu). |
| **Koleksi Preset Akun** | Batas wajar jumlah preset watermark yang dapat disimpan per akun (`20 preset`, masing-masing maks `10 MB`) untuk menjaga operasional pada free tier tanpa antarmuka kuota riwayat terpisah. |
| **Level Proteksi Anti-AI** | Tingkat pertahanan visual & struktural watermark: `standard` (overlay normal satu lapis), `anti-ai` (komposit adaptif luminance dual-pass + variasi posisi/rotasi/opasitas per-tile), dan `max` (ditambah micro-echo dua nada serta micro-grid diagonal tipis untuk mempersulit AI inpainting). |
| **Mode Gerak Video** | Perilaku spasial watermark sepanjang durasi video di FFmpeg.wasm: `static` (diam pada posisi tetap), `floating` (gerak halus terus-menerus pola Lissajous untuk mematahkan pembersihan temporal), dan `zone-hop` (perpindahan zona periodik tiap 2.5-3 detik). |
| **Sidik Jari Forensik DCT** | Payload kepemilikan tak kasat mata (`136 bit`: magic header, level proteksi, timestamp UTC, tag pemilik 8 karakter, dan CRC-16-CCITT) yang ditanam langsung ke koefisien frekuensi menengah `8x8` Block-DCT kanal luminansi gambar secara client-side agar tetap dapat diverifikasi meski watermark visual dihapus. |
| **Batch Export Gambar** | Proses client-side merender seluruh Media Sumber gambar dalam antrean editor secara berurutan memakai satu Konfigurasi Watermark aktif, lalu mengunduh setiap Hasil Watermark satu per satu atau dikemas dalam satu arsip `.zip`. |
