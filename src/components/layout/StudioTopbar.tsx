"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Moon, Sparkles, Sun, X } from "lucide-react";
import { useState, type ReactNode } from "react";

export interface NavItem {
  href: string;
  label: string;
}

const WORKSPACE_NAV_ITEMS: readonly NavItem[] = [
  { href: "/editor", label: "Editor Gambar" },
  { href: "/editor/video", label: "Editor Video" },
  { href: "/presets", label: "Preset Saya" },
  { href: "/history", label: "Riwayat" },
  { href: "/settings", label: "Pengaturan" },
];

export interface StudioTopbarProps {
  navItems?: readonly NavItem[];
  rightSlot?: ReactNode;
  theme?: "light" | "dark" | "system";
  onToggleTheme?: () => void;
}

/**
 * Shared cel-shaded sticky topbar with accessible mobile drawer and theme switch trigger.
 */
export function StudioTopbar({
  navItems = WORKSPACE_NAV_ITEMS,
  rightSlot,
  theme = "system",
  onToggleTheme,
}: StudioTopbarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b-[3px] border-[var(--vk-color-border)] bg-[var(--vk-color-surface)]">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2.5 text-base font-extrabold tracking-tight text-[var(--vk-color-text)] no-underline"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-primary)] text-[var(--vk-color-primary-contrast)] shadow-[2px_3px_0_var(--sk-soft)]"
          >
            <Sparkles className="h-4 w-4" strokeWidth={2.4} />
          </span>
          <span style={{ fontFamily: "var(--vk-font-display)" }}>
            Watermark Studio
          </span>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-1.5 md:flex"
        >
          {navItems.map((item) => {
            const active =
              item.href === "/editor"
                ? pathname === "/editor"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-11 items-center rounded-xl border-2 px-3 py-1.5 text-sm font-bold no-underline transition-colors ${
                  active
                    ? "border-[var(--vk-color-border)] bg-[var(--vk-color-accent)] text-[var(--vk-color-primary-contrast)] shadow-[2px_3px_0_var(--sk-soft)]"
                    : "border-transparent text-[var(--vk-color-muted)] hover:border-[var(--vk-color-border)] hover:bg-[var(--vk-color-surface-alt)] hover:text-[var(--vk-color-text)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {onToggleTheme ? (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Ganti tema tampilan"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)] shadow-[2px_3px_0_var(--sk-soft)] transition-transform active:translate-y-0.5"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          ) : null}

          <div className="hidden sm:flex sm:items-center sm:gap-2">
            {rightSlot}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)] md:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-4 py-3 md:hidden">
          <nav
            aria-label="Navigasi seluler"
            className="flex flex-col gap-1.5"
          >
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`inline-flex min-h-11 items-center rounded-xl border-2 px-3 py-2 text-sm font-bold no-underline ${
                    active
                      ? "border-[var(--vk-color-border)] bg-[var(--vk-color-accent)] text-[var(--vk-color-primary-contrast)]"
                      : "border-transparent bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            {rightSlot ? <div className="pt-2">{rightSlot}</div> : null}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
