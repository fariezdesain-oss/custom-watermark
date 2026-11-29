import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WatermarkKu — Custom Watermark Gambar & Video",
  description:
    "Tambahkan watermark custom milik Anda ke gambar dan video langsung di browser tanpa instalasi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}

