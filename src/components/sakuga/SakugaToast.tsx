"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { SakugaToastElement } from "@/types/sakuga";

export interface SakugaToastHandle {
  show: (message?: string) => void;
  hide: () => void;
}

export interface SakugaToastProps {
  duration?: number;
  message?: string;
  className?: string;
  onDismiss?: () => void;
}

/**
 * React wrapper for the verbatim `<sakuga-toast>` Web Component loaded via `/toast.js`.
 * Keeps its fixed viewport slot while hidden and raises the Sakuga canvas layer while active.
 */
export const SakugaToast = forwardRef<SakugaToastHandle, SakugaToastProps>(
  function SakugaToast(
    { duration = 2.6, message, className = "", onDismiss },
    ref,
  ) {
    const elRef = useRef<SakugaToastElement | null>(null);
    const activeTimerRef = useRef<number | null>(null);
    const onDismissRef = useRef(onDismiss);
    const [active, setActive] = useState(false);
    const [lastMessage, setLastMessage] = useState("");

    useEffect(() => {
      onDismissRef.current = onDismiss;
    }, [onDismiss]);

    useEffect(() => {
      return () => {
        if (activeTimerRef.current !== null) {
          window.clearTimeout(activeTimerRef.current);
        }
      };
    }, []);

    const scheduleInactive = useCallback(function scheduleClear(delayMs: number) {
      if (activeTimerRef.current !== null) {
        window.clearTimeout(activeTimerRef.current);
      }
      activeTimerRef.current = window.setTimeout(() => {
        if (elRef.current?.open) {
          scheduleClear(350);
          return;
        }
        setActive(false);
        activeTimerRef.current = null;
      }, delayMs);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        show(text?: string) {
          const el = elRef.current;
          const resolvedText = text ?? message;
          if (typeof resolvedText === "string") {
            setLastMessage(resolvedText);
          }
          setActive(true);
          scheduleInactive(Math.max(800, Math.round(duration * 1000 + 900)));

          if (!el) return;
          if (typeof el.show === "function") {
            el.show(resolvedText);
            return;
          }

          if (
            typeof window !== "undefined" &&
            window.customElements?.whenDefined
          ) {
            void window.customElements.whenDefined("sakuga-toast").then(() => {
              if (elRef.current === el && typeof el.show === "function") {
                el.show(resolvedText);
              }
            });
          }
        },
        hide() {
          elRef.current?.hide?.();
          scheduleInactive(500);
        },
      }),
      [duration, message, scheduleInactive],
    );

    const handleClick = (event: React.MouseEvent<SakugaToastElement>) => {
      const path = event.nativeEvent.composedPath?.() ?? [];
      const firstEl = path[0];
      if (
        firstEl instanceof HTMLElement &&
        firstEl.getAttribute("part") === "close"
      ) {
        scheduleInactive(500);
        onDismissRef.current?.();
      }
    };

    return (
      <sakuga-toast
        ref={elRef}
        duration={duration}
        message={message}
        data-active={active ? "true" : undefined}
        data-last-message={lastMessage || undefined}
        className={className}
        onClick={handleClick}
        suppressHydrationWarning
      />
    );
  },
);
