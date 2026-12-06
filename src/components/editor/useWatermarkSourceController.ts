"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  DEFAULT_SIGNATURE_WATERMARK_SPEC,
  DEFAULT_TEXT_WATERMARK_SPEC,
  type SignatureWatermarkSpec,
  type TextWatermarkSpec,
  type WatermarkSourceKind,
} from "@/core/domain/watermark-asset";
import { validateWatermarkImageFile } from "@/core/domain/watermark-config";
import type { RasterizedWatermarkAsset } from "@/core/watermark/rasterizer";
import type { ClientPresetItem } from "@/lib/preset-client";
import { readImageBlobDimensions } from "@/lib/media-dimensions";
import type { StageWatermarkAsset } from "./InteractiveWatermarkStage";

export interface UseWatermarkSourceControllerOptions {
  onStatusLoading?: (message: string) => void;
  onStatusReady?: (message: string) => void;
  onStatusError?: (message: string) => void;
  uploadReadyMessage?: string;
  presetReadyMessage?: (presetName: string) => string;
}

/**
 * Shared controller managing all 3 watermark sources (`Upload Foto/Logo`, `Tulisan`, `Tanda Tangan`),
 * saved modal drafts, Account Presets, and object URL cleanup across Image and Video editors.
 */
export function useWatermarkSourceController(
  options: UseWatermarkSourceControllerOptions = {},
) {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const wmUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const loadEpochRef = useRef(0);
  const presetAbortRef = useRef<AbortController | null>(null);

  const [watermarkBlob, setWatermarkBlob] = useState<Blob | null>(null);
  const [watermarkPreview, setWatermarkPreview] =
    useState<StageWatermarkAsset | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [activeSourceKind, setActiveSourceKind] =
    useState<WatermarkSourceKind | null>(null);

  const [textDraft, setTextDraft] = useState<TextWatermarkSpec>(
    DEFAULT_TEXT_WATERMARK_SPEC,
  );
  const [signatureDraft, setSignatureDraft] =
    useState<SignatureWatermarkSpec>(DEFAULT_SIGNATURE_WATERMARK_SPEC);
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      presetAbortRef.current?.abort();
      if (wmUrlRef.current) URL.revokeObjectURL(wmUrlRef.current);
    };
  }, []);

  const setActiveBlobAsset = useCallback(
    (
      blob: Blob,
      meta: { width: number; height: number; name: string },
      next: { presetId: string | null; sourceKind: WatermarkSourceKind },
    ) => {
      if (wmUrlRef.current) URL.revokeObjectURL(wmUrlRef.current);
      const nextUrl = URL.createObjectURL(blob);
      wmUrlRef.current = nextUrl;

      setActivePresetId(next.presetId);
      setActiveSourceKind(next.sourceKind);
      setWatermarkBlob(blob);
      setWatermarkPreview({
        url: nextUrl,
        width: meta.width,
        height: meta.height,
        name: meta.name,
      });
    },
    [],
  );

  const loadWatermarkFile = useCallback(
    async (file: File) => {
      const check = validateWatermarkImageFile(file);
      if (!check.valid) {
        optionsRef.current.onStatusError?.(
          check.error ?? "File watermark tidak valid.",
        );
        return;
      }

      const epoch = ++loadEpochRef.current;
      presetAbortRef.current?.abort();
      try {
        const dims = await readImageBlobDimensions(file);
        if (!mountedRef.current || epoch !== loadEpochRef.current) return;
        setActiveBlobAsset(
          file,
          { width: dims.width, height: dims.height, name: file.name },
          { presetId: null, sourceKind: "image" },
        );
        optionsRef.current.onStatusReady?.(
          optionsRef.current.uploadReadyMessage ??
            "Watermark siap disesuaikan langsung di kanvas pratinjau.",
        );
      } catch {
        if (!mountedRef.current || epoch !== loadEpochRef.current) return;
        optionsRef.current.onStatusError?.(
          "Logo watermark gagal dimuat di browser.",
        );
      }
    },
    [setActiveBlobAsset],
  );

  const handleWatermarkFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
        void loadWatermarkFile(file);
      }
      event.target.value = "";
    },
    [loadWatermarkFile],
  );

  const handleSelectPreset = useCallback(
    async (preset: ClientPresetItem) => {
      if (!preset.preview_url) {
        optionsRef.current.onStatusError?.(
          "URL pratinjau preset tidak tersedia pada storage.",
        );
        return;
      }

      const epoch = ++loadEpochRef.current;
      presetAbortRef.current?.abort();
      const abortController = new AbortController();
      presetAbortRef.current = abortController;

      optionsRef.current.onStatusLoading?.(
        `Memuat preset "${preset.name}"...`,
      );
      try {
        const res = await fetch(preset.preview_url, {
          signal: abortController.signal,
        });
        if (!res.ok) throw new Error("Fetch failed");
        const rawBlob = await res.blob();
        if (rawBlob.type && !rawBlob.type.startsWith("image/")) {
          throw new Error("Format respons preset bukan gambar.");
        }
        const normalizedMime = rawBlob.type || preset.mime_type || "image/png";
        const blob = rawBlob.type
          ? rawBlob
          : new Blob([rawBlob], { type: normalizedMime });
        if (!mountedRef.current || epoch !== loadEpochRef.current) return;
        setActiveBlobAsset(
          blob,
          { width: preset.width, height: preset.height, name: preset.name },
          { presetId: preset.id, sourceKind: "image" },
        );
        const msg = optionsRef.current.presetReadyMessage
          ? optionsRef.current.presetReadyMessage(preset.name)
          : `Preset "${preset.name}" aktif pada kanvas.`;
        optionsRef.current.onStatusReady?.(msg);
      } catch (err) {
        if (
          abortController.signal.aborted ||
          !mountedRef.current ||
          epoch !== loadEpochRef.current
        ) {
          return;
        }
        optionsRef.current.onStatusError?.(
          err instanceof Error && err.message.startsWith("Format")
            ? err.message
            : "Gagal mengambil preset watermark dari storage akun.",
        );
      }
    },
    [setActiveBlobAsset],
  );

  const handleApplyTextAsset = useCallback(
    (spec: TextWatermarkSpec, asset: RasterizedWatermarkAsset) => {
      ++loadEpochRef.current;
      presetAbortRef.current?.abort();
      setTextDraft(spec);
      setActiveBlobAsset(
        asset.blob,
        { width: asset.width, height: asset.height, name: asset.name },
        { presetId: null, sourceKind: "text" },
      );
      optionsRef.current.onStatusReady?.(
        `Watermark tulisan "${asset.name.replace(/^Tulisan:\s*/, "")}" siap di kanvas.`,
      );
    },
    [setActiveBlobAsset],
  );

  const handleApplySignatureAsset = useCallback(
    (spec: SignatureWatermarkSpec, asset: RasterizedWatermarkAsset) => {
      ++loadEpochRef.current;
      presetAbortRef.current?.abort();
      setSignatureDraft(spec);
      setActiveBlobAsset(
        asset.blob,
        { width: asset.width, height: asset.height, name: asset.name },
        { presetId: null, sourceKind: "signature" },
      );
      optionsRef.current.onStatusReady?.(
        `${asset.name} siap disesuaikan di kanvas.`,
      );
    },
    [setActiveBlobAsset],
  );

  const markPresetActivated = useCallback((presetId: string) => {
    setActivePresetId(presetId);
  }, []);

  const clearActiveAsset = useCallback(() => {
    ++loadEpochRef.current;
    presetAbortRef.current?.abort();
    if (wmUrlRef.current) {
      URL.revokeObjectURL(wmUrlRef.current);
      wmUrlRef.current = null;
    }
    setActivePresetId(null);
    setActiveSourceKind(null);
    setWatermarkBlob(null);
    setWatermarkPreview(null);
    setTextModalOpen(false);
    setSignatureModalOpen(false);
  }, []);

  const openTextModal = useCallback(() => {
    setSignatureModalOpen(false);
    setTextModalOpen(true);
  }, []);

  const openSignatureModal = useCallback(() => {
    setTextModalOpen(false);
    setSignatureModalOpen(true);
  }, []);

  const openEditActiveGenerated = useCallback(() => {
    if (activeSourceKind === "text") {
      openTextModal();
    } else if (activeSourceKind === "signature") {
      openSignatureModal();
    }
  }, [activeSourceKind, openSignatureModal, openTextModal]);

  return {
    watermarkBlob,
    watermarkPreview,
    activePresetId,
    activeSourceKind,
    textDraft,
    signatureDraft,
    textModalOpen,
    setTextModalOpen,
    signatureModalOpen,
    setSignatureModalOpen,
    openTextModal,
    openSignatureModal,
    handleWatermarkFileChange,
    handleSelectPreset,
    handleApplyTextAsset,
    handleApplySignatureAsset,
    openEditActiveGenerated,
    markPresetActivated,
    clearActiveAsset,
  };
}
