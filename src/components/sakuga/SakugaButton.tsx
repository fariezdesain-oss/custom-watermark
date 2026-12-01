"use client";

import "@/types/sakuga";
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
    };

    return (
      <sakuga-button
        ref={elRef}
        id={id}
        variant={variant === "secondary" ? "secondary" : undefined}
        type={type}
        disabled={disabled || undefined}
        data-full={fullWidth ? "true" : undefined}
        className={`${fullWidth ? "w-full" : ""} ${className}`.trim()}
        aria-label={ariaLabel}
        onClick={handleClick}
        suppressHydrationWarning
      >
        {children}
      </sakuga-button>
    );
  },
);
