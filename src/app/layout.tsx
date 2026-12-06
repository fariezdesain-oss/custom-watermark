import type { Metadata, Viewport } from "next";
import { KumoBackdrop } from "@/components/layout/KumoBackdrop";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import {
  THEME_INIT_SCRIPT,
  ThemeProvider,
} from "@/components/theme/ThemeProvider";
import { STUDIO_FONT_VARIABLE_CLASSES } from "./studio-fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Watermark Studio - Custom Watermark Gambar & Video",
  description:
    "Pasang watermark custom (PNG transparan, JPG, WebP) ke gambar dan video MP4 langsung di browser dengan privasi penuh.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico?v=3", sizes: "48x48", type: "image/x-icon" },
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon.ico?v=3"],
    apple: [{ url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FF5FA8",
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
      className={STUDIO_FONT_VARIABLE_CLASSES}
    >
      <head>
        <script
          id="wm-theme-init"
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="anime-halftone-bg min-h-screen antialiased">
        <KumoBackdrop />
        <ThemeProvider>
          <SmoothScrollProvider>
            <PwaRegistrar />
            {children}
          </SmoothScrollProvider>
        </ThemeProvider>
        {/* Plain script tags (non-module) as required by Sakuga VFX */}
        <script src="/button.js" defer />
        <script src="/slider.js" defer />
        <script src="/toggle.js" defer />
        <script src="/progress.js" defer />
        <script src="/toast.js" defer />
      </body>
    </html>
  );
}
