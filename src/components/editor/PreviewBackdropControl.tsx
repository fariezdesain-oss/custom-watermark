"use client";

import { useState, type ReactNode } from "react";

import { AlertCircle, Loader2 } from "lucide-react";
import { SakugaButton } from "@/components/sakuga/SakugaButton";
import {
  formatFillCss,
  type WatermarkFillConfig,
} from "@/core/domain/watermark-asset";

export type PreviewBackdropMode = "dark" | "light";

export const CHECKERBOARD_BACKDROP_STYLES: Record<
  PreviewBackdropMode,
  {
    backgroundColor: string;
    backgroundImage: string;
    backgroundSize: string;
    backgroundPosition: string;
  }
> = {
  dark: {
    backgroundColor: "#1D1A4A",
    backgroundImage:
      "linear-gradient(45deg, #27235E 25%, transparent 25%), linear-gradient(-45deg, #27235E 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #27235E 75%), linear-gradient(-45deg, transparent 75%, #27235E 75%)",
    backgroundSize: "20px 20px",
    backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
  },
  light: {
    backgroundColor: "#FFF8F3",
    backgroundImage:
      "linear-gradient(45deg, #EAE4F7 25%, transparent 25%), linear-gradient(-45deg, #EAE4F7 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #EAE4F7 75%), linear-gradient(-45deg, transparent 75%, #EAE4F7 75%)",
    backgroundSize: "20px 20px",
    backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
  },
};

export interface PreviewBackdropToggleProps {
  value: PreviewBackdropMode;
  onChange: (mode: PreviewBackdropMode) => void;
}

/**
 * Shared dark/light checkerboard switcher used inside Text and Signature modals
 * so both white and dark watermarks remain legible during preview.
 */
export function PreviewBackdropToggle({
  value,
  onChange,
}: PreviewBackdropToggleProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-pressed={value === "dark"}
        onClick={() => onChange("dark")}
        className={`min-h-11 rounded-lg border-2 border-[var(--vk-color-border)] px-2.5 text-[11px] font-bold ${
          value === "dark"
            ? "bg-[#1D1A4A] text-white"
            : "bg-[var(--vk-color-surface)] text-[var(--vk-color-text)]"
        }`}
      >
        Latar Gelap
      </button>
      <button
        type="button"
        aria-pressed={value === "light"}
        onClick={() => onChange("light")}
        className={`min-h-11 rounded-lg border-2 border-[var(--vk-color-border)] px-2.5 text-[11px] font-bold ${
          value === "light"
            ? "bg-[#1D1A4A] text-white"
            : "bg-[var(--vk-color-surface)] text-[var(--vk-color-text)]"
        }`}
      >
        Latar Terang
      </button>
    </div>
  );
}

export function ModalAlertBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 p-3 text-xs font-semibold text-[var(--vk-color-danger)]"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function TypographyPreviewBox({
  label,
  text,
  placeholder,
  backdrop,
  onBackdropChange,
  cssVar,
  fallbackFamily,
  fontWeight,
  fontStyle,
  fill,
  textSizeClass = "text-2xl",
}: {
  label: string;
  text: string;
  placeholder: string;
  backdrop: PreviewBackdropMode;
  onBackdropChange: (mode: PreviewBackdropMode) => void;
  cssVar: string;
  fallbackFamily: string;
  fontWeight: string;
  fontStyle: "normal" | "italic";
  fill: WatermarkFillConfig;
  textSizeClass?: string;
}) {
  const trimmed = text.trim();
  const gradientCss =
    fill.kind === "gradient" ? formatFillCss(fill) : undefined;

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold">{label}</span>
        <PreviewBackdropToggle value={backdrop} onChange={onBackdropChange} />
      </div>

      <div
        className="flex min-h-24 items-center justify-center overflow-hidden rounded-xl border-2 border-[var(--vk-color-border)] p-4 text-center"
        style={CHECKERBOARD_BACKDROP_STYLES[backdrop]}
      >
        <span
          className={`max-w-full whitespace-pre-wrap break-words leading-snug ${textSizeClass} ${
            trimmed ? "" : "opacity-65"
          }`}
          style={{
            fontFamily: `var(${cssVar}), ${fallbackFamily}`,
            fontWeight,
            fontStyle,
            ...(fill.kind === "solid"
              ? { color: fill.color }
              : {
                  backgroundImage: gradientCss,
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  color: "transparent",
                }),
          }}
        >
          {trimmed || placeholder}
        </span>
      </div>
    </div>
  );
}

export function ModalFooterActions({
  submitting,
  submitLabel,
  submittingLabel,
  onCancel,
}: {
  submitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  onCancel: () => void;
}) {
  return (
    <div className="sakuga-modal-actions grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 pt-1 sm:flex sm:flex-nowrap sm:items-center sm:justify-end sm:gap-2.5">
      <SakugaButton
        variant="secondary"
        className="sakuga-btn-mini"
        disabled={submitting}
        onClick={onCancel}
      >
        Batal
      </SakugaButton>
      <SakugaButton
        type="submit"
        variant="primary"
        className="sakuga-btn-mini"
        disabled={submitting}
      >
        {submitting ? (
          <span className="inline-flex items-center gap-1.5">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>{submittingLabel}</span>
          </span>
        ) : (
          submitLabel
        )}
      </SakugaButton>
    </div>
  );
}

export function CollapsibleFontStyleGrid<T extends { id: string }>({
  items,
  selectedId,
  topCount = 6,
  groupLabel,
  columnsClassName = "grid-cols-2 sm:grid-cols-3",
  disabled = false,
  renderItem,
}: {
  items: readonly T[];
  selectedId: string;
  topCount?: number;
  groupLabel: string;
  columnsClassName?: string;
  disabled?: boolean;
  renderItem: (item: T) => ReactNode;
}) {
  const topItems = items.slice(0, topCount);
  const hasMore = items.length > topCount;
  const [expanded, setExpanded] = useState(
    () =>
      hasMore &&
      items.some((item) => item.id === selectedId) &&
      !topItems.some((item) => item.id === selectedId),
  );
  const visibleItems = expanded || !hasMore ? items : topItems;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <div
        className={
          expanded
            ? "max-h-64 min-w-0 overflow-y-auto overflow-x-hidden p-0.5 pr-1"
            : "min-w-0"
        }
      >
        <div
          role="group"
          aria-label={groupLabel}
          className={`grid min-w-0 gap-2 ${columnsClassName}`}
        >
          {visibleItems.map((item) => renderItem(item))}
        </div>
      </div>
      {hasMore ? (
        <button
          type="button"
          disabled={disabled}
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-dashed border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 py-2 text-xs font-bold text-[var(--vk-color-text)] transition-colors hover:bg-[var(--vk-color-surface-alt)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {expanded
            ? `Ringkas (${topCount} Teratas)`
            : `Tampilkan Semua (${items.length})`}
        </button>
      ) : null}
    </div>
  );
}
