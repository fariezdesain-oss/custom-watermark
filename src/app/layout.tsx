import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Watermark Studio - Custom Watermark Gambar & Video",
  description:
    "Pasang watermark custom (PNG transparan, JPG, WebP) ke gambar dan video MP4 langsung di browser dengan privasi penuh.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      data-theme="system"
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="anime-halftone-bg min-h-screen antialiased">
        {children}
        {/* Plain script tags (non-module) as required by Sakuga VFX */}
        <script src="/button.js" defer />
        <script src="/slider.js" defer />
      </body>
    </html>
  );
}
