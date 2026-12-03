# Glosarium Domain (Ubiquitous Language)

Gunakan istilah baku berikut secara konsisten di kode, skema database, API, pengujian, dan antarmuka pengguna **Watermark Studio**.

| Istilah Baku | Definisi |
| :--- | :--- |
| **Media Sumber** | File gambar (hingga 100 MB, JPG/PNG/WebP) atau video lokal (MP4/WebM/MOV) milik pengguna yang akan diberi watermark. Tidak pernah diunggah ke server pemrosesan. |
| **Watermark Custom** | Aset watermark milik pengguna yang ditempelkan di atas Media Sumber, bersumber dari unggahan gambar (PNG transparan, JPG, atau WebP; maks 10 MB), **Tulisan** (teks dengan gaya font dan warna solid/gradasi), atau **Tanda Tangan** (goresan asli/penyesuaian gaya atau font tanda tangan dengan warna solid/gradasi) yang dirasterisasi menjadi PNG transparan lokal di browser. |
| **Preset Watermark** | File Watermark Custom beserta metadata dimensinya yang disimpan ke ruang privat akun (`watermarks/{user_id}/{uuid}.{ext}`) agar dapat dipakai ulang sekali klik. |
| **Konfigurasi Watermark** | Kumpulan parameter visual watermark: mode (`single` atau `tiling`), preset posisi atau koordinat normalisasi `(x, y)`, ukuran `%` lebar media (`5%` sampai `100%`), opacity (`0%` sampai `100%`), margin tepi (`0%` sampai `20%`), rotasi (`-180` sampai `180` derajat), dan jarak tiling (`5%` sampai `100%`). |
| **Mode Single** | Penempatan satu instance Watermark Custom pada posisi tertentu (via 5 preset posisi atau geser manual `custom`) agar media tetap bersih dan estetik. |
| **Mode Tiling** | Penempatan Watermark Custom secara berulang membentuk pola grid/diagonal di seluruh permukaan gambar atau video. |
| **Hasil Watermark** | File gambar (`jpg`, `png`, `webp`) atau video (`mp4`) keluaran proses browser yang dapat diunduh langsung dan opsional disimpan ke akun (`results/{user_id}/{uuid}.{ext}`) selama 30 hari. |
| **Akun Terautentikasi** | Pengguna yang masuk via Email/Password atau Google OAuth memakai Better Auth (`user` + `session` di Neon Serverless PostgreSQL). Seluruh rute editor, preset, riwayat, dan pengaturan mewajibkan akun login (tanpa Mode Tamu). |
| **Kuota Penyimpanan** | Batas total kapasitas storage privat (`250 MB` per user), jumlah preset (`20 preset` per user), batas ukuran file preset (`10 MB`), dan batas ukuran file hasil simpan (`100 MB` per file) untuk menjaga operasional pada free tier. |
