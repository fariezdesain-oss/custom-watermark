"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStudioTheme, type AppTheme } from "@/lib/theme";
import type { SakugaToggleElement } from "@/types/sakuga";

export interface SakugaToggleProps {
  checked: boolean;
  label: string;
  name?: string;
  value?: string;
  disabled?: boolean;
  compact?: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * React wrapper for `<sakuga-toggle>` from `/toggle.js` reading `el.checked` on `change`.
 */
export function SakugaToggle({
  checked,
  label,
  name,
  value,
  disabled = false,
  compact = false,
  onChange,
}: SakugaToggleProps) {
  const toggleRef = useRef<SakugaToggleElement | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const el = toggleRef.current;
    if (!el) return;

    const handleChange = () => {
      onChangeRef.current(Boolean(el.checked));
    };

    el.addEventListener("change", handleChange);
    return () => {
      el.removeEventListener("change", handleChange);
    };
  }, []);

  // Setting el.checked via effect jumps to settled frame without animation & stays hydration-safe.
  useEffect(() => {
    const el = toggleRef.current;
    if (!el) return;
    if (Boolean(el.checked) !== checked) {
      el.checked = checked;
    }
  }, [checked]);

  return (
    <sakuga-toggle
      ref={toggleRef}
      label={label}
      name={name}
      value={value}
      disabled={disabled || undefined}
      className={compact ? "sakuga-toggle-compact" : undefined}
      suppressHydrationWarning
    />
  );
}

export interface SakugaThemeToggleProps {
  size?: "compact" | "full";
  themeOverride?: AppTheme;
  onThemeSelected?: (nextTheme: "light" | "dark") => void;
}

/**
 * Sakuga VFX theme switch flanked by Sun (light) and Moon (dark) indicators.
 */
export function SakugaThemeToggle({
  size = "compact",
  themeOverride,
  onThemeSelected,
}: SakugaThemeToggleProps) {
  const { resolvedTheme, setTheme } = useStudioTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const rawIsDark = themeOverride
    ? themeOverride === "dark" ||
      (themeOverride === "system" && resolvedTheme === "dark")
    : resolvedTheme === "dark";
  // Keep SSR and initial hydration identical even under async Server Component streaming.
  const effectiveIsDark = mounted ? rawIsDark : false;

  const applyMode = (nextMode: "light" | "dark") => {
    if (onThemeSelected) {
      onThemeSelected(nextMode);
      return;
    }
    setTheme(nextMode);
  };

  if (size === "full") {
    return (
      <div
        role="group"
        aria-label="Saklar tema terang dan gelap"
        className="flex items-center justify-center gap-3 rounded-2xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-4 py-2"
      >
        <button
          type="button"
          onClick={() => applyMode("light")}
          aria-label="Aktifkan mode terang"
          aria-pressed={!effectiveIsDark}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold transition-colors ${
            !effectiveIsDark
              ? "border-[var(--vk-color-border)] bg-[#FFE4F1] text-[#1D1A4A] shadow-[2px_3px_0_var(--sk-acc)]"
              : "border-transparent text-[var(--vk-color-muted)]"
          }`}
        >
          <Sun className="h-4 w-4" aria-hidden="true" />
          <span>Terang</span>
        </button>

        <SakugaToggle
          checked={effectiveIsDark}
          label="Ganti tema gelap atau terang"
          name="themeDark"
          onChange={(nextChecked) => applyMode(nextChecked ? "dark" : "light")}
        />

        <button
          type="button"
          onClick={() => applyMode("dark")}
          aria-label="Aktifkan mode gelap"
          aria-pressed={effectiveIsDark}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold transition-colors ${
            effectiveIsDark
              ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[2px_3px_0_var(--sk-pri)]"
              : "border-transparent text-[var(--vk-color-muted)]"
          }`}
        >
          <Moon className="h-4 w-4" aria-hidden="true" />
          <span>Gelap</span>
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex min-h-11 items-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-2 shadow-[2px_3px_0_var(--sk-soft)]">
      <Sun
        className="h-4 w-4 shrink-0 text-[var(--sk-sun-color)] transition-colors"
        aria-hidden="true"
      />
      <div className="inline-flex h-11 w-[74px] items-center justify-center overflow-visible">
        <SakugaToggle
          checked={effectiveIsDark}
          label="Ganti tema gelap atau terang"
          name="themeDark"
          compact
          onChange={(nextChecked) => applyMode(nextChecked ? "dark" : "light")}
        />
      </div>
      <Moon
        className="h-4 w-4 shrink-0 text-[var(--sk-moon-color)] transition-colors"
        aria-hidden="true"
      />
    </div>
  );
}
