# Custom Watermark Web App

Aplikasi web client-side untuk menambahkan watermark custom pada gambar dan video dengan penyimpanan privat terisolasi per akun.

## Language

**Media Sumber**:
File gambar atau video lokal milik pengguna yang akan diberi watermark di browser dan tidak pernah dikirim ke server pemrosesan.
_Avoid_: Raw media, source upload, input server

**Watermark Custom**:
File gambar milik pengguna sendiri (PNG transparan sebagai format utama, JPG, atau WebP) yang ditempelkan di atas Media Sumber.
_Avoid_: Stempel, overlay bawaan, aset sistem

**Preset Watermark**:
Watermark Custom beserta metadata dimensinya yang disimpan ke ruang privat akun pengguna agar dapat dipakai ulang dengan sekali klik.
_Avoid_: Template, bookmark watermark, favorit

**Konfigurasi Watermark**:
Sekumpulan parameter visual penempatan watermark: mode (`single` atau `tiling`), preset posisi atau koordinat ternormalisasi `(xRatio, yRatio)`, ukuran persen, opacity, margin persen, rotasi derajat, dan jarak tiling.
_Avoid_: Settings gambar, style config, options

**Mode Single**:
Penempatan satu instance Watermark Custom pada posisi tertentu (via preset tepi/tengah atau digeser manual) agar media tetap estetik.
_Avoid_: Single stamp, normal mode

**Mode Tiling**:
Penempatan Watermark Custom secara berulang membentuk pola grid/diagonal di seluruh bidang Media Sumber.
_Avoid_: Pattern mode, repeat grid, watermark penuh

**Hasil Watermark**:
File gambar (JPG, PNG, WebP) atau video (MP4) keluaran proses browser yang dapat diunduh langsung dan opsional disimpan ke akun selama masa retensi 30 hari.
_Avoid_: Output file, export record

**Mode Tamu**:
Penggunaan editor tanpa login untuk memproses dan mengunduh Hasil Watermark langsung tanpa akses simpan Preset Watermark atau riwayat akun.
_Avoid_: Anonymous account, free trial

**Kuota Penyimpanan**:
Batas total kapasitas storage privat (byte), jumlah Preset Watermark, dan ukuran simpan per file milik satu akun agar operasional tetap di dalam batas free tier.
_Avoid_: Limit user, disk quota

