"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

export interface NbModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  variant?: "default" | "confirm";
  children: React.ReactNode;
  footer?: React.ReactNode;
  closeLabel?: string;
}

export function NbModal({
  open,
  onClose,
  title,
  variant = "default",
  children,
  footer,
  closeLabel = "Tutup dialog",
}: NbModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const panel = panelRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusable = (): HTMLElement[] => {
      if (!panel) return [];
      return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.getAttribute("aria-hidden") !== "true"
      );
    };

    const focusables = getFocusable();
    if (focusables.length > 0) {
      focusables[0]?.focus();
    } else {
      panel?.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab" || !panel) {
        return;
      }

      const items = getFocusable();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }

      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className={variant === "confirm" ? "vk-modal vk-confirm" : "vk-modal"}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="vk-modal-backdrop"
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
      />
      <div ref={panelRef} className="vk-modal-panel" tabIndex={-1}>
        <div className="vk-modal-head">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="nb-btn nb-btn--white nb-btn--sm"
            aria-label={closeLabel}
            onClick={() => onCloseRef.current()}
          >
            <X size={16} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
        <div className="vk-modal-body">{children}</div>
        {footer ? <div className="vk-modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

