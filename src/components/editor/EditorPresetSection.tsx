"use client";

import Link from "next/link";
import { BookmarkPlus, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
 * Shared 1-click preset gallery + "Simpan sebagai Preset" control embedded in Image & Video editors.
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
  const autoAppliedRef = useRef(false);
  const allowAutoApplyRef = useRef(allowAutoApply);
  useEffect(() => {
    allowAutoApplyRef.current = allowAutoApply;
  }, [allowAutoApply]);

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

  const handleSaveCurrentAsPreset = async () => {
    if (!currentWatermarkBlob || disabled) return;
    setSaving(true);
    try {
      const cleanedStem = currentWatermarkName
        ?.replace(/\.(png|jpe?g|webp)$/i, "")
        .trim();
      const baseName =
        cleanedStem && cleanedStem.length > 0
          ? cleanedStem
          : `Preset ${presets.length + 1}`;
      const created = await uploadWatermarkPresetClient({
        file: currentWatermarkBlob,
        name: baseName.slice(0, 80),
        setAsDefault: presets.length === 0,
      });
      setPresets((prev) => [created, ...prev]);
      onPresetCreated?.(created);
      void fetchUserPresetsClient()
        .then((refreshed) => {
          setPresets(refreshed.items);
          onQuotaLoaded?.(refreshed.usage);
        })
        .catch(() => undefined);
      onSuccess?.(`Preset "${created.name}" berhasil disimpan ke akun.`);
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

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between pt-1">
        <span className="text-xs font-bold">Preset Akun (1-klik)</span>
        <Link
          href="/presets"
          className="inline-flex min-h-11 items-center text-xs font-semibold text-[var(--vk-color-muted)] underline"
        >
          Kelola Preset
        </Link>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--vk-color-muted)]">
          Memuat galeri preset akun...
        </p>
      ) : presets.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                onClick={() => void onApplyPreset(preset)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] px-3 text-xs font-bold disabled:opacity-50 ${isActive
                    ? "bg-[#FFE4F1] text-[#1D1A4A] shadow-[3px_3px_0_#FF5FA8]"
                    : "bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] shadow-[2px_2px_0_var(--sk-soft)]"
                  }`}
              >
                {isActive ? (
                  <Check className="h-3.5 w-3.5 text-[#FF5FA8]" aria-hidden="true" />
                ) : null}
                <span>{preset.name}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-[var(--vk-color-muted)]">
          Belum ada preset tersimpan. Unggah logo langsung atau simpan ke akun.
        </p>
      )}

      {currentWatermarkBlob && !activePresetId ? (
        <button
          type="button"
          disabled={saving || disabled}
          onClick={() => void handleSaveCurrentAsPreset()}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 text-xs font-extrabold text-[var(--vk-color-text)] disabled:opacity-50"
        >
          <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{saving ? "Menyimpan Preset..." : "Simpan sebagai Preset"}</span>
        </button>
      ) : null}
    </div>
  );
}
