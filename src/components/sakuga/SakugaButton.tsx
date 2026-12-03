"use client";

import { forwardRef, useImperativeHandle, useRef, type ReactNode } from "react";
import type { SakugaButtonElement } from "@/types/sakuga";

export interface SakugaButtonHandle {
  done: (holdSeconds?: number) => void;
}

export interface SakugaButtonProps {
  children: ReactNode;
  variant?: "primary" | "secondary";
  type?: "button" | "submit";
  disabled?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
  id?: string;
  onClick?: () => void;
}

/**
 * React wrapper for the verbatim `<sakuga-button>` Web Component loaded via `/button.js`.
 */
export const SakugaButton = forwardRef<SakugaButtonHandle, SakugaButtonProps>(
  function SakugaButton(
    {
      children,
      variant = "primary",
      type = "button",
      disabled = false,
      fullWidth = false,
      compact = false,
      className = "",
      ariaLabel,
      id,
      onClick,
    },
    ref,
  ) {
    const elRef = useRef<SakugaButtonElement | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        done(holdSeconds = 1.8) {
          elRef.current?.done?.(holdSeconds);
        },
      }),
      [],
    );

    const handleClick = () => {
      if (disabled) return;
      onClick?.();
      // When custom element script isn't loaded (e.g. Vitest jsdom), trigger parent form submit.
      if (
        type === "submit" &&
        !onClick &&
        typeof window !== "undefined" &&
        !window.customElements?.get("sakuga-button")
      ) {
        const form = elRef.current?.closest("form");
        if (form) {
          if (typeof form.requestSubmit === "function") {
            form.requestSubmit();
          } else {
            form.dispatchEvent(
              new Event("submit", { bubbles: true, cancelable: true }),
            );
          }
        }
      }
    };

    return (
      <sakuga-button
        ref={elRef}
        id={id}
        variant={variant === "secondary" ? "secondary" : undefined}
        type={type}
        disabled={disabled || undefined}
        data-full={fullWidth ? "true" : undefined}
        className={`${fullWidth ? "w-full" : ""} ${compact ? "sakuga-btn-compact" : ""} ${className}`.trim()}
        aria-label={ariaLabel}
        onClick={handleClick}
        suppressHydrationWarning
      >
        {children}
      </sakuga-button>
    );
  },
);
