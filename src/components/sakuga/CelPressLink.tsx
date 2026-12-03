"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

export interface CelPressLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
  variant?: "surface" | "surface-alt" | "accent";
  ariaLabel?: string;
}

/**
 * Tactile Anime Cel-Shaded navigation link with squash-on-press physics,
 * shadow collapse, and sakura burst feedback for fast taps and clicks.
 */
export function CelPressLink({
  href,
  children,
  className = "",
  variant = "surface",
  ariaLabel,
}: CelPressLinkProps) {
  const [pressing, setPressing] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const triggerPress = () => {
    setPressing(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setPressing(false);
      timerRef.current = null;
    }, 220);
  };

  const bgClass =
    variant === "accent"
      ? "bg-[var(--vk-color-surface)] shadow-[4px_5px_0_var(--sk-acc)] border-[3px]"
      : variant === "surface-alt"
        ? "bg-[var(--vk-color-surface-alt)] shadow-[3px_3px_0_var(--sk-soft)] border-2"
        : "bg-[var(--vk-color-surface)] shadow-[3px_4px_0_var(--sk-soft)] border-2";

  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      data-pressing={pressing ? "true" : undefined}
      onPointerDown={triggerPress}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          triggerPress();
        }
      }}
      className={`cel-press-btn relative inline-flex min-h-11 items-center justify-center rounded-xl border-[var(--vk-color-border)] font-bold text-[var(--vk-color-text)] no-underline ${bgClass} ${className}`.trim()}
    >
      {children}
    </Link>
  );
}
