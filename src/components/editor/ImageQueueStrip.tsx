"use client";

import { Plus, Trash2, X } from "lucide-react";

export interface QueuedSourceImage {
  id: string;
  file: File;
  url: string;
  width: number;
  height: number;
  filename: string;
  sizeLabel: string;
}

export interface ImageQueueStripProps {
  items: readonly QueuedSourceImage[];
  activeId: string | null;
  disabled?: boolean;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAddClick: () => void;
  onClearAll: () => void;
}

/**
 * Thumbnail strip allowing users to inspect, append, switch, or remove multiple
 * queued source images in the Image Watermark Editor.
 */
export function ImageQueueStrip({
  items,
  activeId,
  disabled = false,
  onSelect,
  onRemove,
  onAddClick,
  onClearAll,
}: ImageQueueStripProps) {
  if (items.length === 0) return null;

  return (
    <section
      aria-label="Antrean gambar sumber"
      className="grid w-full min-w-0 max-w-full gap-2.5 rounded-2xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-3 shadow-[4px_5px_0_var(--sk-soft)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-xs font-extrabold tracking-tight text-[var(--vk-color-text)] sm:text-sm">
            Antrean Gambar ({items.length} foto)
          </h2>
          {items.length > 1 ? (
            <span className="cel-badge shrink-0">Batch Aktif</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={onAddClick}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 text-xs font-extrabold text-[var(--vk-color-text)] transition-colors hover:bg-[var(--vk-color-surface)] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Tambah</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onClearAll}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 text-xs font-bold text-[var(--vk-color-danger)] transition-colors hover:bg-[var(--vk-color-danger)]/10 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Hapus Semua</span>
          </button>
        </div>
      </div>

      <div
        data-lenis-prevent
        className="flex w-full min-w-0 max-w-full gap-2 overflow-x-auto pb-1"
      >
        {items.map((item, index) => {
          const isActive = item.id === activeId;
          return (
            <div
              key={item.id}
              className={`flex shrink-0 items-center rounded-xl border-2 transition-colors ${
                isActive
                  ? "border-[#FF5FA8] bg-[#1D1A4A] text-white shadow-[3px_3px_0_#FF5FA8]"
                  : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)] hover:bg-[var(--vk-color-surface)]"
              }`}
            >
              <button
                type="button"
                disabled={disabled}
                aria-current={isActive ? "true" : undefined}
                aria-label={`Pratinjau gambar ${index + 1}: ${item.filename}`}
                onClick={() => onSelect(item.id)}
                className="flex min-h-11 max-w-[205px] items-center gap-2 rounded-l-lg px-2 py-1.5 text-left disabled:opacity-50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.url}
                  alt={item.filename}
                  width={item.width}
                  height={item.height}
                  className="h-10 w-10 shrink-0 rounded-md border border-[var(--vk-color-border)] bg-black/20 object-cover"
                />
                <span className="grid min-w-0">
                  <span className="truncate text-xs font-extrabold leading-tight">
                    {index + 1}. {item.filename}
                  </span>
                  <span
                    className={`cel-mono truncate text-[11px] leading-tight ${
                      isActive
                        ? "text-white/85"
                        : "text-[var(--vk-color-muted)]"
                    }`}
                  >
                    {item.width}x{item.height} · {item.sizeLabel}
                  </span>
                </span>
              </button>

              <button
                type="button"
                disabled={disabled}
                aria-label={`Hapus ${item.filename}`}
                onClick={() => onRemove(item.id)}
                className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-r-lg border-l px-1.5 transition-colors disabled:opacity-50 ${
                  isActive
                    ? "border-white/25 text-white hover:bg-white/15"
                    : "border-[var(--vk-color-border)]/25 text-[var(--vk-color-muted)] hover:bg-[var(--vk-color-danger)]/15 hover:text-[var(--vk-color-danger)]"
                }`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
