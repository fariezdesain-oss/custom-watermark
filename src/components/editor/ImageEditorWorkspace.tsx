"use client";

import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { StudioTopbar } from "@/components/layout/StudioTopbar";
import { CelMotionCard } from "@/components/motion/CelMotionCard";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import {
  SakugaButton,
  type SakugaButtonHandle,
} from "@/components/sakuga/SakugaButton";
import { SakugaProgress } from "@/components/sakuga/SakugaProgress";
import {
  DEFAULT_WATERMARK_CONFIG,
  validateSourceImageFile,
  type ExportImageFormat,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import {
  exportWatermarkedImageBatch,
  type BatchDownloadMode,
  type BatchExportProgress,
} from "@/core/media/batch-export";
import { readImageBlobDimensions } from "@/lib/media-dimensions";
import { useStudioTheme } from "@/lib/theme";
import { EditorPresetSection } from "./EditorPresetSection";
import { ForensicVerifyModal } from "./ForensicVerifyModal";
import {
  ImageQueueStrip,
  type QueuedSourceImage,
} from "./ImageQueueStrip";
import {
  InteractiveWatermarkStage,
  type StageMediaSource,
} from "./InteractiveWatermarkStage";
import { useWatermarkSourceController } from "./useWatermarkSourceController";
import { WatermarkControlsPanel } from "./WatermarkControlsPanel";
import { WatermarkSourceControls } from "./WatermarkSourceControls";

export interface ImageEditorWorkspaceProps {
  initialConfig?: WatermarkConfig;
  accountDefaultConfig?: WatermarkConfig;
  initialPresetId?: string | null;
  defaultOwnerTag?: string;
}

const DEFAULT_EMPTY_MESSAGE =
  "Drop atau pilih 1 atau lebih gambar JPG, PNG, atau WebP hingga 100 MB per file untuk memulai kanvas.";

function formatBytesMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function createQueuedImageId(seq: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `img-${Date.now()}-${seq}`;
}

/**
 * Interactive Canvas API Image Watermark Editor rendered at `/editor`.
 * Supports multi-image upload, shared watermark preview switching, and batch export/download.
 */
export function ImageEditorWorkspace({
  initialConfig = DEFAULT_WATERMARK_CONFIG,
  accountDefaultConfig,
  initialPresetId = null,
  defaultOwnerTag = "",
}: ImageEditorWorkspaceProps) {
  const router = useRouter();
  const { theme, toggleLightDark } = useStudioTheme();
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const exportBtnRef = useRef<SakugaButtonHandle | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const exportLockRef = useRef(false);
  const mountedRef = useRef(true);
  const imageSeqRef = useRef(0);
  const mediaUrlsRef = useRef<Set<string>>(new Set());
  const sourceImagesRef = useRef<QueuedSourceImage[]>([]);

  const [config, setConfig] = useState<WatermarkConfig>(() => ({
    ...initialConfig,
    forensicOwnerTag: initialConfig.forensicOwnerTag || defaultOwnerTag,
  }));
  const [zoomPercent, setZoomPercent] = useState(100);
  const [stickyFollow, setStickyFollow] = useState(true);
  const [sourceImages, setSourceImages] = useState<QueuedSourceImage[]>([]);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const [downloadMode, setDownloadMode] =
    useState<BatchDownloadMode>("individual");
  const [exportProgress, setExportProgress] =
    useState<BatchExportProgress | null>(null);

  const [statusState, setStatusState] = useState<
    "empty" | "ready" | "loading" | "success" | "error"
  >("empty");
  const [statusMessage, setStatusMessage] = useState<string>(
    DEFAULT_EMPTY_MESSAGE,
  );
  const [exportInfo, setExportInfo] = useState<string | null>(null);

  const activeImage = useMemo(() => {
    if (sourceImages.length === 0) return null;
    return (
      sourceImages.find((item) => item.id === activeImageId) ??
      sourceImages[0] ??
      null
    );
  }, [sourceImages, activeImageId]);

  const mediaPreview = useMemo<StageMediaSource | null>(() => {
    if (!activeImage) return null;
    return {
      kind: "image",
      url: activeImage.url,
      width: activeImage.width,
      height: activeImage.height,
      filename: activeImage.filename,
      sizeLabel: activeImage.sizeLabel,
    };
  }, [activeImage]);

  useEffect(() => {
    mountedRef.current = true;
    const urls = mediaUrlsRef.current;
    return () => {
      mountedRef.current = false;
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const wm = useWatermarkSourceController({
    onStatusLoading: (message) => {
      setStatusState("loading");
      setStatusMessage(message);
    },
    onStatusReady: (message) => {
      setStatusState("ready");
      setStatusMessage(message);
    },
    onStatusError: (message) => {
      setStatusState("error");
      setStatusMessage(message);
    },
  });

  const loadSourceImages = useCallback(async (files: readonly File[]) => {
    if (exportLockRef.current || files.length === 0) return;

    const addedItems: QueuedSourceImage[] = [];
    let skippedCount = 0;
    let firstError: string | null = null;

    for (const file of files) {
      const check = validateSourceImageFile(file);
      if (!check.valid) {
        skippedCount += 1;
        firstError ??= check.error ?? "File gambar tidak valid.";
        continue;
      }

      try {
        const dims = await readImageBlobDimensions(file);
        if (!mountedRef.current) return;
        const url = URL.createObjectURL(file);
        mediaUrlsRef.current.add(url);
        imageSeqRef.current += 1;
        addedItems.push({
          id: createQueuedImageId(imageSeqRef.current),
          file,
          url,
          width: dims.width,
          height: dims.height,
          filename: file.name,
          sizeLabel: formatBytesMb(file.size),
        });
      } catch {
        if (!mountedRef.current) return;
        skippedCount += 1;
        firstError ??=
          "Gambar gagal dibaca browser. Pastikan file tidak rusak.";
      }
    }

    if (!mountedRef.current) return;

    if (addedItems.length === 0) {
      setStatusState("error");
      setStatusMessage(firstError ?? "File gambar tidak valid.");
      return;
    }

    const prev = sourceImagesRef.current;
    const next = [...prev, ...addedItems];
    sourceImagesRef.current = next;
    setSourceImages(next);
    setActiveImageId(addedItems[0]!.id);
    setExportInfo(null);

    const skipNote =
      skippedCount > 0
        ? ` (${skippedCount} file dilewati: ${firstError ?? "tidak valid"}).`
        : "";
    setStatusState("ready");
    if (next.length === 1) {
      setStatusMessage(
        `Media siap. Pasang atau pilih watermark custom Anda.${skipNote}`,
      );
    } else {
      setStatusMessage(
        `${addedItems.length} gambar ditambahkan (${next.length} foto dalam antrean). Klik thumbnail untuk pratinjau.${skipNote}`,
      );
    }
  }, []);

  const handleSourceFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    if (files.length > 0) {
      void loadSourceImages(files);
    }
    event.target.value = "";
  };

  const handleDropOnStage = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (isExporting) return;
    const dropped = event.dataTransfer.files
      ? Array.from(event.dataTransfer.files)
      : [];
    if (dropped.length > 0) {
      void loadSourceImages(dropped);
    }
  };

  const handleRemoveImage = useCallback(
    (id: string) => {
      if (exportLockRef.current) return;
      const prev = sourceImagesRef.current;
      const idx = prev.findIndex((item) => item.id === id);
      if (idx === -1) return;
      const removed = prev[idx]!;
      URL.revokeObjectURL(removed.url);
      mediaUrlsRef.current.delete(removed.url);
      const next = prev.filter((item) => item.id !== id);
      sourceImagesRef.current = next;
      setSourceImages(next);

      if (next.length === 0) {
        setActiveImageId(null);
        setStatusState("empty");
        setStatusMessage(DEFAULT_EMPTY_MESSAGE);
        setExportInfo(null);
      } else {
        setActiveImageId((currentActive) => {
          if (currentActive !== id) return currentActive;
          return next[Math.min(idx, next.length - 1)]!.id;
        });
        setStatusState("ready");
        setStatusMessage(
          `${next.length} gambar tersisa dalam antrean dan siap diekspor.`,
        );
      }
    },
    [],
  );

  const handleClearAllImages = useCallback(() => {
    if (exportLockRef.current) return;
    for (const item of sourceImagesRef.current) {
      URL.revokeObjectURL(item.url);
      mediaUrlsRef.current.delete(item.url);
    }
    sourceImagesRef.current = [];
    setSourceImages([]);
    setActiveImageId(null);
    setExportInfo(null);
    setStatusState("empty");
    setStatusMessage(DEFAULT_EMPTY_MESSAGE);
  }, []);

  const handleExport = async () => {
    if (exportLockRef.current) return;
    if (sourceImages.length === 0 || !wm.watermarkBlob) {
      setStatusState("error");
      setStatusMessage(
        "Pilih minimal 1 gambar sumber dan watermark terlebih dahulu sebelum mengekspor.",
      );
      return;
    }

    const totalCount = sourceImages.length;
    const effectiveMode: BatchDownloadMode =
      totalCount > 1 ? downloadMode : "individual";

    exportLockRef.current = true;
    setIsExporting(true);
    setStatusState("loading");
    setExportProgress({
      current: 1,
      total: totalCount,
      currentFilename: sourceImages[0]!.filename,
    });
    setStatusMessage(
      totalCount > 1
        ? `Memproses 1/${totalCount} gambar (${sourceImages[0]!.filename}) secara lokal di browser...`
        : "Merender gambar resolusi penuh secara lokal di browser...",
    );

    try {
      const summary = await exportWatermarkedImageBatch({
        items: sourceImages.map((item) => ({ id: item.id, file: item.file })),
        watermarkBlob: wm.watermarkBlob,
        config,
        downloadMode: effectiveMode,
        onProgress: (progress) => {
          if (!mountedRef.current) return;
          setExportProgress(progress);
          if (progress.total > 1) {
            setStatusMessage(
              `Memproses ${progress.current}/${progress.total} gambar (${progress.currentFilename}) secara lokal di browser...`,
            );
          }
        },
      });

      if (!mountedRef.current) return;
      exportBtnRef.current?.done(1.8);

      const firstItem = summary.items[0];
      const failureNote =
        summary.failed.length > 0
          ? ` ${summary.failed.length} gambar gagal diproses.`
          : "";

      if (summary.items.length === 1 && firstItem && !summary.zipFilename) {
        setExportInfo(firstItem.outputName);
        setStatusState("success");
        setStatusMessage(
          `Export ${summary.format.toUpperCase()} selesai (${firstItem.width}x${firstItem.height} px, ${formatBytesMb(firstItem.byteSize)}). File diunduh langsung dari browser.${failureNote}`,
        );
      } else if (summary.zipFilename) {
        setExportInfo(summary.zipFilename);
        setStatusState("success");
        setStatusMessage(
          `Export ${summary.items.length} gambar ${summary.format.toUpperCase()} selesai (${formatBytesMb(summary.totalBytes)}). Seluruh hasil dikemas dalam 1 file ZIP dan diunduh dari browser.${failureNote}`,
        );
      } else {
        setExportInfo(`${summary.items.length} file ${summary.format.toUpperCase()}`);
        setStatusState("success");
        setStatusMessage(
          `Export ${summary.items.length} gambar ${summary.format.toUpperCase()} selesai (${formatBytesMb(summary.totalBytes)}). Semua ${summary.items.length} file diunduh langsung dari browser.${failureNote}`,
        );
      }
    } catch (error) {
      if (!mountedRef.current) return;
      setStatusState("error");
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kegagalan saat merender gambar.",
      );
    } finally {
      exportLockRef.current = false;
      if (mountedRef.current) {
        setIsExporting(false);
        setExportProgress(null);
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <StudioTopbar
        theme={theme}
        onToggleTheme={toggleLightDark}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <ScrollWordHeading
              as="h1"
              className="text-2xl font-extrabold"
              style={{ fontFamily: "var(--vk-font-display)" }}
            >
              Editor Watermark Gambar
            </ScrollWordHeading>
            <p className="mt-1 text-sm text-[var(--vk-color-muted)]">
              Proses 100% lokal di browser memakai Canvas API (maks 100 MB per
              gambar). Unggah satu atau banyak foto sekaligus, lalu geser dan
              atur watermark langsung di kanvas.
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => setVerifyModalOpen(true)}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-1.5 text-center text-xs font-bold leading-tight text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] sm:flex-initial"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Cek Forensik</span>
            </button>
            <SakugaButton
              variant="secondary"
              compact
              onClick={() => router.push("/editor/video")}
            >
              Buka Editor Video
            </SakugaButton>
            <SakugaButton
              variant="secondary"
              compact
              onClick={() => router.push("/settings")}
            >
              Default Akun
            </SakugaButton>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_372px] lg:items-start lg:gap-5">
          <div
            className={`max-lg:contents lg:grid lg:min-w-0 lg:gap-4 ${
              stickyFollow ? "lg:sticky lg:top-[84px] lg:z-20" : ""
            }`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDropOnStage}
          >
            <InteractiveWatermarkStage
              media={mediaPreview}
              watermark={wm.watermarkPreview}
              config={config}
              defaultPositionConfig={accountDefaultConfig ?? initialConfig}
              zoomPercent={zoomPercent}
              onZoomChange={setZoomPercent}
              onConfigInput={setConfig}
              onConfigCommit={setConfig}
              stickyFollow={stickyFollow}
              onStickyFollowChange={setStickyFollow}
              emptyDescription="Pilih 1 atau banyak gambar JPG, PNG, atau WebP hingga 100 MB per file untuk memulai pratinjau kanvas."
              onPickMediaClick={() => {
                if (!isExporting) {
                  sourceInputRef.current?.click();
                }
              }}
            />

            <ImageQueueStrip
              items={sourceImages}
              activeId={activeImage?.id ?? null}
              disabled={isExporting}
              onSelect={setActiveImageId}
              onRemove={handleRemoveImage}
              onAddClick={() => {
                if (!isExporting) {
                  sourceInputRef.current?.click();
                }
              }}
              onClearAll={handleClearAllImages}
            />

            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              {statusState === "empty" ? (
                <div
                  data-state="empty"
                  className="flex min-w-0 items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-sm sm:col-span-2"
                >
                  <ImagePlus className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    <strong>Area kosong:</strong> {statusMessage}
                  </span>
                </div>
              ) : null}

              {statusState === "loading" ? (
                <div
                  data-state="loading"
                  role="status"
                  className="flex min-w-0 items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-sm sm:col-span-2"
                >
                  <Loader2
                    className="mt-0.5 h-4 w-4 shrink-0 animate-spin"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">{statusMessage}</span>
                </div>
              ) : null}

              {statusState === "error" ? (
                <div
                  data-state="error"
                  role="alert"
                  className="flex min-w-0 items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 p-3.5 text-sm text-[var(--vk-color-danger)] sm:col-span-2"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{statusMessage}</span>
                </div>
              ) : null}

              {statusState === "ready" || statusState === "success" ? (
                <div
                  data-state="success"
                  role="status"
                  className="flex min-w-0 items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-3.5 text-sm sm:col-span-2"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 break-words">
                    <strong>
                      {statusState === "success"
                        ? "Siap diunduh:"
                        : "Siap diekspor:"}
                    </strong>{" "}
                    {statusMessage}
                    {exportInfo ? (
                      <span className="cel-mono ml-2 text-xs text-[var(--vk-color-muted)]">
                        ({exportInfo})
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <CelMotionCard
            as="aside"
            immediate
            hoverStyle="none"
            ariaLabel="Panel kontrol watermark"
            className="grid min-w-0 grid-cols-1 gap-5 p-4 sm:p-5"
          >
            <div className="grid min-w-0 grid-cols-1 gap-3 border-b-2 border-[var(--vk-color-border)]/15 pb-4">
              <div className="flex flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                <h2 className="text-sm font-extrabold">
                  1. Media &amp; Watermark Custom
                </h2>
                <span className="cel-mono shrink-0 whitespace-nowrap text-[11px] text-[var(--vk-color-muted)] sm:text-xs">
                  {sourceImages.length > 0
                    ? `${sourceImages.length} foto · PNG/JPG/WebP`
                    : "PNG / JPG / WebP"}
                </span>
              </div>

              <input
                ref={sourceInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Upload file gambar sumber"
                onChange={handleSourceFileChange}
              />

              <div className="grid grid-cols-1 items-start gap-2 min-[360px]:grid-cols-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => sourceInputRef.current?.click()}
                  className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-2 py-1.5 text-center text-[11px] font-extrabold leading-tight text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] transition-colors hover:bg-[var(--vk-color-surface-alt)] disabled:opacity-50 min-[390px]:text-xs sm:gap-1.5 sm:px-3"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {sourceImages.length > 0 ? "Tambah Gambar" : "Pilih Gambar"}
                  </span>
                </button>
                <WatermarkSourceControls
                  controller={wm}
                  disabled={isExporting || statusState === "loading"}
                  fileInputAriaLabel="Upload file watermark custom"
                />
              </div>

              <EditorPresetSection
                activePresetId={wm.activePresetId}
                currentWatermarkBlob={wm.watermarkBlob}
                currentWatermarkName={wm.watermarkPreview?.name}
                initialPresetIdToApply={initialPresetId}
                disabled={isExporting}
                allowAutoApply={!wm.watermarkBlob}
                onApplyPreset={wm.handleSelectPreset}
                onPresetCreated={(created) => wm.markPresetActivated(created.id)}
                onError={(msg) => {
                  setStatusState("error");
                  setStatusMessage(msg);
                }}
                onSuccess={(msg) => {
                  setStatusState("success");
                  setStatusMessage(msg);
                }}
              />
            </div>

            <WatermarkControlsPanel
              config={config}
              onConfigInput={setConfig}
              onConfigCommit={setConfig}
              defaultOwnerTag={defaultOwnerTag}
              disabled={isExporting || statusState === "loading"}
            />

            <div className="grid min-w-0 grid-cols-1 gap-3">
              <h3 className="text-sm font-extrabold">
                5. Export Hasil Gambar
              </h3>

              <div className="grid gap-1.5">
                <label htmlFor="export-format" className="text-xs font-bold">
                  Format Output Gambar
                </label>
                <select
                  id="export-format"
                  disabled={isExporting}
                  className="cel-select"
                  value={config.imageFormat}
                  onChange={(event) =>
                    setConfig((prev) => ({
                      ...prev,
                      imageFormat: event.target.value as ExportImageFormat,
                    }))
                  }
                >
                  <option value="png">PNG (Lossless &amp; Tajam)</option>
                  <option value="jpg">JPG (Ukuran Ringan)</option>
                  <option value="webp">WebP (Modern &amp; Hemat)</option>
                </select>
              </div>

              {sourceImages.length > 1 ? (
                <div className="grid gap-1.5">
                  <span className="text-xs font-bold">
                    Mode Unduhan Batch ({sourceImages.length} foto)
                  </span>
                  <div
                    role="group"
                    aria-label="Mode unduhan batch"
                    className="grid grid-cols-2 gap-2 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-1"
                  >
                    <button
                      type="button"
                      disabled={isExporting}
                      aria-pressed={downloadMode === "individual"}
                      onClick={() => setDownloadMode("individual")}
                      className={`min-h-11 rounded-lg border-2 px-2 text-xs font-extrabold transition-colors ${
                        downloadMode === "individual"
                          ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[2px_2px_0_#FF5FA8]"
                          : "border-transparent bg-transparent text-[var(--vk-color-muted)] hover:text-[var(--vk-color-text)]"
                      }`}
                    >
                      File Terpisah ({sourceImages.length})
                    </button>
                    <button
                      type="button"
                      disabled={isExporting}
                      aria-pressed={downloadMode === "zip"}
                      onClick={() => setDownloadMode("zip")}
                      className={`min-h-11 rounded-lg border-2 px-2 text-xs font-extrabold transition-colors ${
                        downloadMode === "zip"
                          ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[2px_2px_0_#FF5FA8]"
                          : "border-transparent bg-transparent text-[var(--vk-color-muted)] hover:text-[var(--vk-color-text)]"
                      }`}
                    >
                      1 Arsip ZIP
                    </button>
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--vk-color-muted)]">
                    {downloadMode === "individual"
                      ? `Semua ${sourceImages.length} foto akan diunduh satu per satu. Izinkan unduhan ganda jika diminta browser.`
                      : `Semua ${sourceImages.length} foto dikemas menjadi 1 file .zip agar praktis diunduh sekaligus.`}
                  </p>
                </div>
              ) : null}

              {isExporting && exportProgress && exportProgress.total > 1 ? (
                <SakugaProgress
                  compact
                  label={`Memproses ${exportProgress.current}/${exportProgress.total} foto`}
                  value={exportProgress.current / exportProgress.total}
                />
              ) : null}

              <SakugaButton
                ref={exportBtnRef}
                variant="primary"
                fullWidth
                disabled={
                  isExporting ||
                  statusState === "loading" ||
                  sourceImages.length === 0 ||
                  !wm.watermarkBlob
                }
                onClick={handleExport}
              >
                {isExporting
                  ? exportProgress && exportProgress.total > 1
                    ? `Merender ${exportProgress.current}/${exportProgress.total} Gambar...`
                    : "Merender Gambar..."
                  : sourceImages.length > 1
                    ? `Export & Download ${sourceImages.length} Gambar${downloadMode === "zip" ? " (ZIP)" : ""}`
                    : "Export & Download Gambar"}
              </SakugaButton>
            </div>
          </CelMotionCard>
        </div>
      </main>

      <ForensicVerifyModal
        open={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
      />
    </div>
  );
}
