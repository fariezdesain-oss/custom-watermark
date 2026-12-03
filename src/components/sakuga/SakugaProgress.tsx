"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import type { SakugaProgressElement } from "@/types/sakuga";

export interface SakugaProgressHandle {
  set: (progress: number, instant?: boolean) => void;
  reset: () => void;
}

export interface SakugaProgressProps {
  label: string;
  value?: number;
  doneLabel?: string;
  compact?: boolean;
  className?: string;
  onDone?: () => void;
}

/**
 * React wrapper for the verbatim `<sakuga-progress>` Web Component loaded via `/progress.js`.
 * Never attaches the `demo` attribute so production progress strictly tracks the real task.
 */
export const SakugaProgress = forwardRef<
  SakugaProgressHandle,
  SakugaProgressProps
>(function SakugaProgress(
  { label, value = 0, doneLabel = "Selesai ✓", compact = false, className = "", onDone },
  ref,
) {
  const elRef = useRef<SakugaProgressElement | null>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useImperativeHandle(
    ref,
    () => ({
      set(progress: number, instant = false) {
        const clamped = Math.max(0, Math.min(1, progress));
        elRef.current?.set?.(clamped, instant);
      },
      reset() {
        elRef.current?.reset?.();
      },
    }),
    [],
  );

  useEffect(() => {
    const el = elRef.current;
    if (!el) return undefined;

    const syncProgress = () => {
      const clamped = Math.max(0, Math.min(1, value));
      if (clamped === 0) {
        el.reset?.();
      } else {
        el.set?.(clamped);
      }
    };

    if (typeof el.set === "function") {
      syncProgress();
      return undefined;
    }

    let cancelled = false;
    if (typeof window !== "undefined" && window.customElements?.whenDefined) {
      void window.customElements.whenDefined("sakuga-progress").then(() => {
        if (!cancelled && elRef.current === el && typeof el.set === "function") {
          syncProgress();
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [value]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return undefined;
    const handleDone = () => {
      onDoneRef.current?.();
    };
    el.addEventListener("sakuga:done", handleDone);
    return () => {
      el.removeEventListener("sakuga:done", handleDone);
    };
  }, []);

  return (
    <div
      className={`sakuga-progress-field ${compact ? "sakuga-progress-field-compact" : ""} ${className}`.trim()}
    >
      <sakuga-progress
        ref={elRef}
        label={label}
        done-label={doneLabel}
        suppressHydrationWarning
      />
    </div>
  );
});
