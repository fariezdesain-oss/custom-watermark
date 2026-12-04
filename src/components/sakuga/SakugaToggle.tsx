"use client";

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
  const [animPhase, setAnimPhase] = useState<"idle" | "to-light" | "to-dark">(
    "idle",
  );
  const prevEffectiveDarkRef = useRef<boolean | null>(null);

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

  useEffect(() => {
    if (!mounted) return;
    if (prevEffectiveDarkRef.current === null) {
      prevEffectiveDarkRef.current = effectiveIsDark;
      return;
    }
    if (prevEffectiveDarkRef.current !== effectiveIsDark) {
      prevEffectiveDarkRef.current = effectiveIsDark;
      const nextPhase = effectiveIsDark ? "to-dark" : "to-light";
      setAnimPhase(nextPhase);
      const timer = window.setTimeout(() => {
        setAnimPhase((cur) => (cur === nextPhase ? "idle" : cur));
      }, 850);
      return () => window.clearTimeout(timer);
    }
  }, [mounted, effectiveIsDark]);

  const applyMode = (nextMode: "light" | "dark") => {
    if (onThemeSelected) {
      onThemeSelected(nextMode);
      return;
    }
    setTheme(nextMode);
  };

  const pillWithKnobIcons = (variant: "compact" | "balanced") => {
    const stage = (
      <div
        data-theme-anim={animPhase}
        className={`sakuga-toggle-stage ${
          variant === "compact"
            ? "sakuga-toggle-stage-compact"
            : "sakuga-toggle-stage-balanced"
        }`}
      >
        <SakugaToggle
          checked={effectiveIsDark}
          label="Ganti tema gelap atau terang"
          name="themeDark"
          compact={variant === "compact"}
          bare
          onChange={(nextChecked) => applyMode(nextChecked ? "dark" : "light")}
        />
        <span className="sakuga-knob-icon sakuga-knob-icon-sun" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            className="sakuga-sun-svg h-[23px] w-[23px] overflow-visible"
          >
            <g className="sakuga-sun-rays" stroke="#1D1A4A" strokeWidth="2.1" strokeLinecap="round">
              <line x1="12" y1="1.8" x2="12" y2="4.1" />
              <line x1="12" y1="19.9" x2="12" y2="22.2" />
              <line x1="1.8" y1="12" x2="4.1" y2="12" />
              <line x1="19.9" y1="12" x2="22.2" y2="12" />
              <line x1="4.8" y1="4.8" x2="6.4" y2="6.4" />
              <line x1="19.2" y1="4.8" x2="17.6" y2="6.4" />
              <line x1="4.8" y1="19.2" x2="6.4" y2="17.6" />
              <line x1="19.2" y1="19.2" x2="17.6" y2="17.6" />
            </g>
            <circle
              className="sakuga-sun-core"
              cx="12"
              cy="12"
              r="4.7"
              fill="#FDE047"
              stroke="#1D1A4A"
              strokeWidth="2"
            />
            <path
              d="M9.8 10.6a2.5 2.5 0 0 1 2.7-1.6"
              fill="none"
              stroke="#FFF8F3"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              className="sakuga-sun-kira"
              d="M20.2 2.4L20.8 4.1L22.5 4.7L20.8 5.3L20.2 7L19.6 5.3L17.9 4.7L19.6 4.1Z"
              fill="#FF5FA8"
              stroke="#1D1A4A"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="sakuga-knob-icon sakuga-knob-icon-moon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            className="sakuga-moon-svg h-[22px] w-[22px] overflow-visible"
          >
            <path
              className="sakuga-moon-body"
              d="M14.4 4.2A7.7 7.7 0 1 0 19.8 15.6A6.1 6.1 0 0 1 14.4 4.2Z"
              fill="#FDE68A"
              stroke="#1D1A4A"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M9.2 8.7a4.6 4.6 0 0 0-.6 4.1"
              fill="none"
              stroke="#FFF8F3"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            <path
              className="sakuga-moon-star-a"
              d="M18.2 4.6L18.8 6.2L20.4 6.8L18.8 7.4L18.2 9L17.6 7.4L16 6.8L17.6 6.2Z"
              fill="#8F8DF7"
              stroke="#1D1A4A"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <path
              className="sakuga-moon-star-b"
              d="M20.4 10.2L20.8 11.2L21.8 11.6L20.8 12L20.4 13L20 12L19 11.6L20 11.2Z"
              fill="#FF5FA8"
              stroke="#1D1A4A"
              strokeWidth="0.8"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
    );

    if (variant === "balanced") {
      return <span className="sakuga-toggle-full-box">{stage}</span>;
    }

    return stage;
  };

  if (size === "full") {
    return (
      <div
        role="group"
        aria-label="Saklar tema terang dan gelap"
        className="flex items-center justify-center gap-3 py-1 sm:gap-4"
      >
        <button
          type="button"
          onClick={() => applyMode("light")}
          aria-label="Aktifkan mode terang"
          aria-pressed={!effectiveIsDark}
          title="Mode Terang"
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-transparent transition-[transform,opacity,color] duration-150 hover:scale-110 active:scale-95 motion-reduce:transform-none ${
            !effectiveIsDark
              ? "text-[#1D1A4A] opacity-100"
              : "text-[var(--vk-color-muted)] opacity-75 hover:opacity-100 hover:text-[var(--vk-color-text)]"
          }`}
        >
          <svg
            viewBox="0 0 36 36"
            aria-hidden="true"
            className="h-8 w-8 overflow-visible"
          >
            <g
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinejoin="round"
              fill={!effectiveIsDark ? "#FDE047" : "#EDE9FE"}
            >
              <polygon points="18,2.2 19.8,7.4 18,8.5 16.2,7.4" />
              <polygon points="18,33.8 19.8,28.6 18,27.5 16.2,28.6" />
              <polygon points="2.2,18 7.4,16.2 8.5,18 7.4,19.8" />
              <polygon points="33.8,18 28.6,16.2 27.5,18 28.6,19.8" />
              <polygon points="6.8,6.8 11.2,9.2 10.6,10.6 9.2,11.2" />
              <polygon points="29.2,6.8 24.8,9.2 25.4,10.6 26.8,11.2" />
              <polygon points="6.8,29.2 11.2,26.8 10.6,25.4 9.2,24.8" />
              <polygon points="29.2,29.2 24.8,26.8 25.4,25.4 26.8,24.8" />
            </g>
            <circle
              cx="18"
              cy="18"
              r="6.4"
              fill={!effectiveIsDark ? "#FDE047" : "#EDE9FE"}
              stroke="currentColor"
              strokeWidth="1.8"
            />
            {!effectiveIsDark ? (
              <>
                <path
                  d="M22.9 14.3a5.8 5.8 0 0 1-8.6 7.8 5.6 5.6 0 0 0 8.6-7.8Z"
                  fill="#F59E0B"
                  opacity="0.45"
                />
                <path
                  d="M14.7 15.8a3.6 3.6 0 0 1 4-2.2"
                  fill="none"
                  stroke="#FFFBEB"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <path
                  d="M29.4 4.4L30.2 6.5L32.3 7.3L30.2 8.1L29.4 10.2L28.6 8.1L26.5 7.3L28.6 6.5Z"
                  fill="#FF5FA8"
                  stroke="currentColor"
                  strokeWidth="0.95"
                  strokeLinejoin="round"
                />
              </>
            ) : null}
          </svg>
        </button>

        {pillWithKnobIcons("balanced")}

        <button
          type="button"
          onClick={() => applyMode("dark")}
          aria-label="Aktifkan mode gelap"
          aria-pressed={effectiveIsDark}
          title="Mode Gelap"
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-transparent transition-[transform,opacity,color] duration-150 hover:scale-110 active:scale-95 motion-reduce:transform-none ${
            effectiveIsDark
              ? "text-[#FFF8F3] opacity-100"
              : "text-[var(--vk-color-muted)] opacity-75 hover:opacity-100 hover:text-[var(--vk-color-text)]"
          }`}
        >
          <svg
            viewBox="0 0 36 36"
            aria-hidden="true"
            className="h-8 w-8 overflow-visible"
          >
            <path
              d="M21.8 6.4A11.4 11.4 0 1 0 28.6 24.6A8.7 8.7 0 0 1 21.8 6.4Z"
              fill={effectiveIsDark ? "#FDE68A" : "#EDE9FE"}
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinejoin="round"
            />
            {effectiveIsDark ? (
              <path
                d="M13.6 13.4a7.3 7.3 0 0 0-.9 6.6"
                fill="none"
                stroke="#FFFBEB"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            ) : null}
            <path
              d="M26.8 6.4L27.7 8.8L30.1 9.7L27.7 10.6L26.8 13L25.9 10.6L23.5 9.7L25.9 8.8Z"
              fill={effectiveIsDark ? "#8F8DF7" : "#C5BEF5"}
              stroke="currentColor"
              strokeWidth="0.95"
              strokeLinejoin="round"
            />
            <path
              d="M30.2 15.2L30.8 16.7L32.3 17.3L30.8 17.9L30.2 19.4L29.6 17.9L28.1 17.3L29.6 16.7Z"
              fill={effectiveIsDark ? "#FF5FA8" : "#F9A8D4"}
              stroke="currentColor"
              strokeWidth="0.85"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex h-11 w-[76px] shrink-0 items-center justify-center overflow-visible">
      {pillWithKnobIcons("compact")}
    </div>
  );
}
