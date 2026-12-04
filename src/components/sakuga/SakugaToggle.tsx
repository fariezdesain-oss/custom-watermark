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
  bare?: boolean;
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
  bare = false,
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

  // Use attribute toggling so pre-upgrade elements never acquire an own-property shadowing prototype setters.
  useEffect(() => {
    const el = toggleRef.current;
    if (!el) return;
    if (Object.prototype.hasOwnProperty.call(el, "checked")) {
      delete (el as unknown as Record<string, unknown>).checked;
    }
    if (el.hasAttribute("checked") !== checked || Boolean(el.checked) !== checked) {
      el.toggleAttribute("checked", checked);
    }
  }, [checked]);

  const toggleElement = (
    <sakuga-toggle
      ref={toggleRef}
      label={label}
      name={name}
      value={value}
      disabled={disabled || undefined}
      className="sakuga-toggle-bare"
      suppressHydrationWarning
    />
  );

  if (bare) {
    return toggleElement;
  }

  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <span
        className={`min-w-0 flex-1 text-xs font-bold leading-snug text-[var(--vk-color-text)] ${
          disabled ? "opacity-75" : ""
        }`}
      >
        {label}
      </span>
      <span
        className={
          compact ? "sakuga-toggle-compact-box" : "sakuga-toggle-regular-box"
        }
      >
        {toggleElement}
      </span>
    </div>
  );
}

export interface SakugaThemeToggleProps {
  size?: "compact" | "full";
  themeOverride?: AppTheme;
  onThemeSelected?: (nextTheme: "light" | "dark") => void;
}

/**
 * Bare Sakuga VFX pill switch with Sun (light) and Moon (dark) centered inside its knob.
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

  const pillWithKnobIcons = (compact: boolean) => (
    <div
      className={`sakuga-toggle-stage ${
        compact ? "sakuga-toggle-stage-compact" : ""
      }`}
    >
      <SakugaToggle
        checked={effectiveIsDark}
        label="Ganti tema gelap atau terang"
        name="themeDark"
        compact={compact}
        bare
        onChange={(nextChecked) => applyMode(nextChecked ? "dark" : "light")}
      />
      <span className="sakuga-knob-icon sakuga-knob-icon-sun" aria-hidden="true">
        <Sun className="h-[22px] w-[22px] stroke-[2.3]" />
      </span>
      <span className="sakuga-knob-icon sakuga-knob-icon-moon" aria-hidden="true">
        <Moon className="h-[20px] w-[20px] stroke-[2.3]" />
      </span>
    </div>
  );

  if (size === "full") {
    return (
      <div
        role="group"
        aria-label="Saklar tema terang dan gelap"
        className="flex flex-wrap items-center justify-center gap-2 py-1 sm:gap-3"
      >
        <button
          type="button"
          onClick={() => applyMode("light")}
          aria-label="Aktifkan mode terang"
          aria-pressed={!effectiveIsDark}
          className={`inline-flex min-h-11 items-center rounded-xl border-2 px-3 text-xs font-extrabold transition-colors sm:px-3.5 ${
            !effectiveIsDark
              ? "border-[var(--vk-color-border)] bg-[#FFE4F1] text-[#1D1A4A] shadow-[2px_3px_0_var(--sk-acc)]"
              : "border-transparent text-[var(--vk-color-muted)]"
          }`}
        >
          Terang
        </button>

        {pillWithKnobIcons(false)}

        <button
          type="button"
          onClick={() => applyMode("dark")}
          aria-label="Aktifkan mode gelap"
          aria-pressed={effectiveIsDark}
          className={`inline-flex min-h-11 items-center rounded-xl border-2 px-3 text-xs font-extrabold transition-colors sm:px-3.5 ${
            effectiveIsDark
              ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[2px_3px_0_var(--sk-pri)]"
              : "border-transparent text-[var(--vk-color-muted)]"
          }`}
        >
          Gelap
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex h-11 w-[76px] shrink-0 items-center justify-center overflow-visible">
      {pillWithKnobIcons(true)}
    </div>
  );
}
