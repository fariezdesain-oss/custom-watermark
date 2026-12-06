"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export interface CelModalProps {
  open: boolean;
  title: string;
  description?: string;
  size?: "md" | "lg";
  onClose: () => void;
  children: ReactNode;
}

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), sakuga-button:not([disabled]), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

const emptySubscribe = () => () => {};

/**
 * Accessible cel-shaded modal rendered via React Portal into `document.body` so
 * transformed parent cards never trap its fixed centered positioning.
 */
export function CelModal({
  open,
  title,
  description,
  size = "md",
  onClose,
  children,
}: CelModalProps) {
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      wasOpenRef.current = true;
      const card = cardRef.current;
      if (card && !card.contains(document.activeElement)) {
        const firstFocusable = card.querySelector<HTMLElement>(
          FOCUSABLE_SELECTOR,
        );
        (firstFocusable ?? card).focus();
      }
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      const target = previousFocusRef.current;
      previousFocusRef.current = null;
      if (target && target.isConnected) {
        target.focus();
      }
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const dialogs = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="dialog"][aria-modal="true"]',
        ),
      );
      const topmostDialog = dialogs[dialogs.length - 1];
      if (
        topmostDialog &&
        cardRef.current &&
        !topmostDialog.contains(cardRef.current)
      ) {
        return;
      }

      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "Tab" && cardRef.current) {
        const focusables = Array.from(
          cardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => {
          const style = window.getComputedStyle(el);
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            !el.closest("[hidden]")
          );
        });

        if (focusables.length === 0) {
          event.preventDefault();
          cardRef.current.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        } else if (!cardRef.current.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!isClient) {
    return null;
  }

  const widthClass = size === "lg" ? "max-w-xl" : "max-w-md";

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          data-lenis-prevent
          className="fixed inset-0 z-[100] overflow-x-hidden overflow-y-auto bg-black/60 p-3 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onClose();
            }
          }}
        >
          <div
            className="flex min-h-full items-center justify-center"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                onClose();
              }
            }}
          >
            <motion.div
              ref={cardRef}
              tabIndex={-1}
              data-lenis-prevent
              className={`cel-card w-full ${widthClass} my-auto p-5 sm:p-6 focus:outline-none`}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="mb-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="text-lg font-extrabold"
                    style={{ fontFamily: "var(--vk-font-display)" }}
                  >
                    {title}
                  </h2>
                  {description ? (
                    <p className="mt-1 text-sm text-[var(--vk-color-muted)]">
                      {description}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup dialog"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {children}
            </motion.div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
