import React from "react";
import Link from "next/link";
import { ThemeSwitch } from "@/components/ui/ThemeProvider";

export interface NavItem {
  label: string;
  href: string;
  tone?: "yellow" | "blue" | "purple" | "pink" | "green";
  active?: boolean;
}

export interface AppShellProps {
  navItems?: NavItem[];
  navLabel?: string;
  actions?: React.ReactNode;
  footerText?: string;
  footerLinks?: NavItem[];
  children: React.ReactNode;
}

export function BrandLogo() {
  return (
    <Link href="/" className="cw-brand">
      <span className="cw-brand__mark" aria-hidden="true">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 36 36"
          width="32"
          height="32"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="3"
            width="21"
            height="21"
            fill="#E8FFF2"
            stroke="#161616"
            strokeWidth="2.5"
          />
          <path
            d="M7 10V7h3M7 18v2h2"
            fill="none"
            stroke="#161616"
            strokeWidth="2"
          />
          <path
            d="M12 12h21v21H12z"
            fill="#2BFF88"
            stroke="#161616"
            strokeWidth="2.5"
          />
          <path d="M14 14h17v3h-14v14h-3z" fill="#A8FFD2" />
          <rect
            x="16"
            y="16"
            width="13"
            height="13"
            fill="#FFD93D"
            stroke="#161616"
            strokeWidth="2"
          />
          <path
            d="M18.5 19.5l2 6 2-4 2 4 2-6"
            fill="none"
            stroke="#161616"
            strokeWidth="2"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <path
            d="M27.5 4.5v4M25.5 6.5h4"
            fill="none"
            stroke="#00C864"
            strokeWidth="2"
            strokeLinecap="square"
          />
        </svg>
      </span>
      <span>Custom Watermark</span>
    </Link>
  );
}

const DEFAULT_FOOTER_LINKS: NavItem[] = [
  { label: "Editor Gambar", href: "/editor" },
  { label: "Editor Video", href: "/editor/video" },
  { label: "Preset Saya", href: "/presets" },
  { label: "Riwayat", href: "/history" },
];

export function AppShell({
  navItems = [],
  navLabel = "Navigasi utama",
  actions,
  footerText = "Editor watermark gambar dan video berbasis browser.",
  footerLinks = DEFAULT_FOOTER_LINKS,
  children,
}: AppShellProps) {
  return (
    <div className="cw-shell">
      <a href="#konten-utama" className="cw-skip-link">
        Lewati ke konten utama
      </a>

      <header className="cw-topbar">
        <div className="cw-topbar__inner">
          <BrandLogo />

          {navItems.length > 0 ? (
            <nav aria-label={navLabel}>
              <ul className="cw-nav-list">
                {navItems.map((item) => (
                  <li key={`${item.href}-${item.label}`}>
                    <Link
                      href={item.href}
                      className="cw-nav-link"
                      data-nav-tone={item.tone}
                      aria-current={item.active ? "page" : undefined}
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <div className="cw-topbar__actions">
            <ThemeSwitch />
            {actions}
          </div>
        </div>
      </header>

      <main id="konten-utama" className="cw-main" tabIndex={-1}>
        {children}
      </main>

      <footer className="cw-footer">
        <div className="cw-footer__inner">
          <div>
            <strong className="nb-display">Custom Watermark</strong>
            <p className="m-0 mt-1 text-sm text-[var(--vk-color-muted)]">{footerText}</p>
          </div>
          <nav aria-label="Tautan footer">
            <ul className="cw-nav-list">
              {footerLinks.map((item) => (
                <li key={`${item.href}-${item.label}`}>
                  <Link href={item.href} className="cw-nav-link">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}

