"use client";

import Link from "next/link";
import {
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronDown,
  Loader2,
  Star,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  fetchUserPresetsClient,
  uploadWatermarkPresetClient,
  type ClientPresetItem,
  type ClientQuotaUsage,
} from "@/lib/preset-client";

export interface EditorPresetSectionProps {
  activePresetId: string | null;
  currentWatermarkBlob: Blob | null;
  currentWatermarkName?: string;
  initialPresetIdToApply?: string | null;
  disabled?: boolean;
  allowAutoApply?: boolean;
  onApplyPreset: (preset: ClientPresetItem) => Promise<void> | void;
  onPresetCreated?: (preset: ClientPresetItem) => void;
  onQuotaLoaded?: (usage: ClientQuotaUsage) => void;
  onError?: (message: string) => void;
  onSuccess?: (message: string) => void;
}

/**
 * Shared compact preset dropdown + "Simpan sebagai Preset" control embedded in Image & Video editors.
 */
export function EditorPresetSection({
  activePresetId,
  currentWatermarkBlob,
  currentWatermarkName,
  initialPresetIdToApply,
  disabled = false,
  allowAutoApply = true,
  onApplyPreset,
  onPresetCreated,
  onQuotaLoaded,
  onError,
  onSuccess,
}: EditorPresetSectionProps) {
  const [presets, setPresets] = useState<ClientPresetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedPresetId, setSavedPresetId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const menuId = useId();
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const savedTimerRef = useRef<number | null>(null);
  const autoAppliedRef = useRef(false);
  const allowAutoApplyRef = useRef(allowAutoApply);
  useEffect(() => {
    allowAutoApplyRef.current = allowAutoApply;
  }, [allowAutoApply]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        dropdownRef.current &&
        event.target instanceof Node &&
        !dropdownRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [menuOpen]);

  useEffect(() => {
    let active = true;
    fetchUserPresetsClient()
      .then((data) => {
        if (!active) return;
        setPresets(data.items);
        onQuotaLoaded?.(data.usage);

        if (!autoAppliedRef.current && allowAutoApplyRef.current) {
          const target =
            (initialPresetIdToApply
              ? data.items.find((p) => p.id === initialPresetIdToApply)
              : undefined) ?? data.items.find((p) => p.is_default);
          if (target) {
            autoAppliedRef.current = true;
            void onApplyPreset(target);
          }
        }
      })
      .catch(() => {
        // Silently degrade to local-only logo upload when offline or unprovisioned
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialPresetIdToApply, onApplyPreset, onQuotaLoaded]);

  const handleContainerKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    if (!menuOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setMenuOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const count = presets.length;
      if (count === 0) return;
      const activeIdx = itemRefs.current.findIndex(
        (el) => el === document.activeElement,
      );
      const nextIdx =
        event.key === "ArrowDown"
          ? activeIdx < 0
            ? 0
            : (activeIdx + 1) % count
          : activeIdx <= 0
            ? count - 1
            : activeIdx - 1;
      itemRefs.current[nextIdx]?.focus();
    }
  };

  const handleContainerBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const nextFocused = event.relatedTarget;
    if (
      menuOpen &&
      nextFocused instanceof Node &&
      dropdownRef.current &&
      !dropdownRef.current.contains(nextFocused)
    ) {
      setMenuOpen(false);
    }
  };

  const handleSaveCurrentAsPreset = async () => {
    if (!currentWatermarkBlob || disabled || saving) return;
    setSaving(true);
    setSavedPresetId(null);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }

    try {
      const cleanedStem = currentWatermarkName
        ?.replace(/\.(png|jpe?g|webp)$/i, "")
        .trim();
      const baseName =
        cleanedStem && cleanedStem.length > 0
          ? cleanedStem
          : `Preset ${presets.length + 1}`;
      // Saved presets stay non-default unless explicitly marked Default on /presets.
      const created = await uploadWatermarkPresetClient({
        file: currentWatermarkBlob,
        name: baseName.slice(0, 80),
        setAsDefault: false,
      });
      setPresets((prev) => [created, ...prev]);
      onPresetCreated?.(created);
      setSavedPresetId(created.id);
      savedTimerRef.current = window.setTimeout(() => {
        setSavedPresetId(null);
        savedTimerRef.current = null;
      }, 2800);

      void fetchUserPresetsClient()
        .then((refreshed) => {
          setPresets(refreshed.items);
          onQuotaLoaded?.(refreshed.usage);
        })
        .catch(() => undefined);
      onSuccess?.(
        `Preset "${created.name}" berhasil disimpan ke database & halaman Preset Saya.`,
      );
    } catch (error) {
      onError?.(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan logo saat ini sebagai preset.",
      );
    } finally {
      setSaving(false);
    }
  };

  const activePreset = activePresetId
    ? presets.find((item) => item.id === activePresetId) ?? null
    : null;
  const showSavedCheck = Boolean(
    savedPresetId && savedPresetId === activePresetId,
  );

  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <div className="flex min-w-0 items-center justify-between gap-2 pt-1">
        <span className="text-xs font-bold">Preset Akun (1-klik)</span>
        <Link
          href="/presets"
          className="inline-flex min-h-11 shrink-0 items-center text-xs font-semibold text-[var(--vk-color-muted)] underline"
        >
          Kelola Preset
        </Link>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--vk-color-muted)]">
          Memuat preset akun...
        </p>
      ) : presets.length > 0 ? (
        <div
          ref={dropdownRef}
          onKeyDown={handleContainerKeyDown}
          onBlur={handleContainerBlur}
          className="relative min-w-0 w-full"
        >
          <button
            ref={triggerRef}
            type="button"
            disabled={disabled}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={
              activePreset
                ? `Pilih Preset (aktif: ${activePreset.name})`
                : `Pilih Preset (${presets.length} tersimpan)`
            }
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`inline-flex min-h-11 w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border-2 border-[var(--vk-color-border)] px-3 py-1.5 text-xs font-extrabold transition-colors disabled:opacity-50 ${
              activePreset
                ? "bg-[#FFE4F1] text-[#1D1A4A] shadow-[3px_3px_0_#FF5FA8]"
                : "bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] shadow-[2px_2px_0_var(--sk-soft)] hover:bg-[var(--vk-color-surface-alt)]"
            }`}
          >
            <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
              {activePreset ? (
                <Check
                  className="h-3.5 w-3.5 shrink-0 text-[#FF5FA8]"
                  aria-hidden="true"
                />
              ) : (
                <Bookmark
                  className="h-3.5 w-3.5 shrink-0 text-[var(--sk-acc)]"
                  aria-hidden="true"
                />
              )}
              <span className="shrink-0">Pilih Preset</span>
              {activePreset ? (
                <span className="min-w-0 flex-1 truncate text-left font-bold opacity-80">
                  : {activePreset.name}
                </span>
              ) : null}
            </span>

            <span className="inline-flex shrink-0 items-center gap-1.5">
              <span
                className={`cel-mono rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none ${
                  activePreset
                    ? "border-[#1D1A4A]/30 bg-white/75 text-[#1D1A4A]"
                    : "border-[var(--vk-color-border)]/25 bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-muted)]"
                }`}
              >
                {presets.length}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                  menuOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </span>
          </button>

          {menuOpen ? (
            <div
              id={menuId}
              role="menu"
              aria-label="Daftar preset watermark akun"
              className="absolute right-0 left-0 z-40 mt-1.5 grid max-h-60 gap-1 overflow-y-auto rounded-2xl border-[2.5px] border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-1.5 shadow-[4px_5px_0_var(--sk-soft)]"
            >
              {presets.map((preset, index) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    ref={(el) => {
                      itemRefs.current[index] = el;
                    }}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      void onApplyPreset(preset);
                    }}
                    className={`flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-xl border-2 px-2.5 py-1.5 text-left transition-colors ${
                      isActive
                        ? "border-[var(--vk-color-border)] bg-[#FFE4F1] text-[#1D1A4A]"
                        : "border-transparent text-[var(--vk-color-text)] hover:border-[var(--vk-color-border)] hover:bg-[var(--vk-color-surface-alt)]"
                    }`}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--vk-color-border)] bg-[#1D1A4A]">
                      {preset.preview_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={preset.preview_url}
                          alt=""
                          className="h-6 w-6 object-contain"
                        />
                      ) : (
                        <Bookmark className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                      )}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-extrabold">
                        {preset.name}
                      </span>
                      <span className="cel-mono block text-[10px] opacity-75">
                        {preset.width} x {preset.height} px
                      </span>
                    </span>

                    {preset.is_default ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--vk-color-text)]">
                        <Star className="h-2.5 w-2.5 text-[#FF5FA8]" aria-hidden="true" />
                        Default
                      </span>
                    ) : null}

                    {isActive ? (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-[#FF5FA8]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-[var(--vk-color-muted)]">
          Belum ada preset tersimpan. Pilih watermark lalu klik Simpan sebagai Preset.
        </p>
      )}

      {showSavedCheck ? (
        <div
          role="status"
          aria-live="polite"
          data-saved="true"
          className="sakuga-check-pop inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-[var(--vk-color-border)] bg-[#D9FBE6] px-3 text-xs font-extrabold text-[#14532D] shadow-[3px_3px_0_#1D1A4A] dark:bg-[#123D2A] dark:text-[#A7F3D0]"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="12"
              cy="12"
              r="9.5"
              stroke="currentColor"
              strokeWidth="2.2"
              className="sakuga-check-ring"
            />
            <path
              d="M7.5 12.5L10.6 15.6L16.8 9"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="sakuga-check-path"
            />
          </svg>
          <span>Tersimpan ke Preset Saya</span>
        </div>
      ) : currentWatermarkBlob && !activePresetId ? (
        <button
          type="button"
          disabled={saving || disabled}
          onClick={() => void handleSaveCurrentAsPreset()}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 text-xs font-extrabold text-[var(--vk-color-text)] disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{saving ? "Menyimpan Preset..." : "Simpan sebagai Preset"}</span>
        </button>
      ) : null}
    </div>
  );
}
