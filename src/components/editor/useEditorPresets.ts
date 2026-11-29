"use client";

import { useEffect, useRef, useState } from "react";
import type { Dimensions } from "@/core/watermark";
import {
  fetchAccountPresets,
  loadPresetImageAsset,
  markPresetAsDefault,
  uploadWatermarkPreset,
} from "@/lib/presets-client";
import type { EditorPresetSummary } from "./WatermarkControlsPanel";

export interface AppliedPresetWatermark {
  blob: Blob;
  dims: Dimensions;
  label: string;
  presetId: string;
}

export interface UseEditorPresetsOptions {
  isGuest: boolean;
  initialPresets?: EditorPresetSummary[];
  initialPresetId?: string;
  onApplyWatermark: (applied: AppliedPresetWatermark) => void;
  onStatusChange: (
    state: "idle" | "loading" | "error" | "success",
    message: string,
  ) => void;
}

/**
 * Shared client-side hook coordinating Preset Saya 1-click loading,
 * Default preset auto-load on editor open, and saving custom watermarks to account.
 */
export function useEditorPresets({
  isGuest,
  initialPresets = [],
  initialPresetId,
  onApplyWatermark,
  onStatusChange,
}: UseEditorPresetsOptions) {
  const [presets, setPresets] = useState<EditorPresetSummary[]>(initialPresets);
  const [activePresetId, setActivePresetId] = useState<string | null>(
    () =>
      (initialPresetId &&
        initialPresets.find((p) => p.id === initialPresetId)?.id) ||
      initialPresets.find((p) => p.is_default)?.id ||
      null,
  );
  const [savingPreset, setSavingPreset] = useState(false);

  const onApplyRef = useRef(onApplyWatermark);
  const onStatusRef = useRef(onStatusChange);

  useEffect(() => {
    onApplyRef.current = onApplyWatermark;
    onStatusRef.current = onStatusChange;
  }, [onApplyWatermark, onStatusChange]);

  const didAutoLoadRef = useRef(false);

  useEffect(() => {
    if (isGuest || didAutoLoadRef.current) return;
    didAutoLoadRef.current = true;
    let cancelled = false;

    const loadTargetPreset = async (list: EditorPresetSummary[]) => {
      const target =
        (initialPresetId && list.find((p) => p.id === initialPresetId)) ||
        list.find((p) => p.is_default);
      if (!target || !target.preview_url || cancelled) return;

      try {
        const asset = await loadPresetImageAsset(target);
        if (cancelled) return;
        setActivePresetId(target.id);
        onApplyRef.current({
          blob: asset.blob,
          dims: asset.dims,
          label: target.name,
          presetId: target.id,
        });
      } catch {
        // Silently allow manual upload if preset signed URL expired or offline
      }
    };

    if (initialPresets.length > 0) {
      void loadTargetPreset(initialPresets);
    } else {
      fetchAccountPresets()
        .then(async (res) => {
          if (cancelled) return;
          const mapped: EditorPresetSummary[] = res.items.map((item) => ({
            id: item.id,
            name: item.name,
            is_default: item.is_default,
            preview_url: item.preview_url,
          }));
          setPresets(mapped);
          await loadTargetPreset(mapped);
        })
        .catch(() => {
          // Non-fatal in offline/local unconfigured dev mode
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isGuest, initialPresets, initialPresetId]);

  const selectPreset = async (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset?.preview_url) {
      setActivePresetId(presetId);
      return;
    }

    onStatusRef.current("loading", `Memuat preset "${preset.name}"...`);
    try {
      const asset = await loadPresetImageAsset(preset);
      setActivePresetId(preset.id);
      onApplyRef.current({
        blob: asset.blob,
        dims: asset.dims,
        label: preset.name,
        presetId: preset.id,
      });
      onStatusRef.current("idle", "");
    } catch {
      onStatusRef.current(
        "error",
        "Gagal memuat gambar Preset Watermark dari akun.",
      );
    }
  };

  const makeActivePresetDefault = async () => {
    if (!activePresetId || isGuest) return;
    onStatusRef.current("loading", "Menetapkan Preset Default...");
    try {
      const updated = await markPresetAsDefault(activePresetId);
      setPresets((prev) =>
        prev.map((item) => ({
          ...item,
          is_default: item.id === updated.id,
        })),
      );
      onStatusRef.current(
        "success",
        `Preset "${updated.name}" ditetapkan sebagai Preset Default.`,
      );
    } catch (err) {
      onStatusRef.current(
        "error",
        err instanceof Error
          ? err.message
          : "Gagal memperbarui Preset Default.",
      );
    }
  };

  const saveCurrentAsPreset = async (params: {
    watermarkFile: Blob | null;
    watermarkDim: Dimensions;
    name: string;
    setAsDefault: boolean;
  }): Promise<boolean> => {
    if (!params.watermarkFile) {
      onStatusRef.current(
        "error",
        "Unggah Watermark Custom terlebih dahulu sebelum menyimpan preset.",
      );
      return false;
    }

    const cleanName = params.name.trim();
    if (!cleanName) {
      onStatusRef.current(
        "error",
        "Nama preset watermark tidak boleh kosong.",
      );
      return false;
    }

    setSavingPreset(true);
    onStatusRef.current(
      "loading",
      `Mengunggah preset "${cleanName}" ke penyimpanan privat...`,
    );

    try {
      const created = await uploadWatermarkPreset({
        file: params.watermarkFile,
        name: cleanName,
        width: Math.max(1, Math.round(params.watermarkDim.width)),
        height: Math.max(1, Math.round(params.watermarkDim.height)),
        setAsDefault: params.setAsDefault,
      });

      const summary: EditorPresetSummary = {
        id: created.id,
        name: created.name,
        is_default: created.is_default,
        preview_url: created.preview_url,
      };

      setPresets((prev) => {
        const cleaned = created.is_default
          ? prev.map((p) => ({ ...p, is_default: false }))
          : prev;
        return [summary, ...cleaned];
      });
      setActivePresetId(created.id);
      onStatusRef.current(
        "success",
        `Preset "${created.name}" berhasil disimpan ke akun Anda.`,
      );
      return true;
    } catch (err) {
      onStatusRef.current(
        "error",
        err instanceof Error
          ? err.message
          : "Gagal menyimpan preset watermark ke akun.",
      );
      return false;
    } finally {
      setSavingPreset(false);
    }
  };

  return {
    presets,
    activePresetId,
    setActivePresetId,
    savingPreset,
    selectPreset,
    makeActivePresetDefault,
    saveCurrentAsPreset,
  };
}

