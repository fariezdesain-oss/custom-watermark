"use client";

import Link from "next/link";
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
import {
  DEFAULT_WATERMARK_CONFIG,
  validateSourceImageFile,
  type ExportImageFormat,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import { renderWatermarkedImage } from "@/core/media/canvas-engine";
import { readImageBlobDimensions } from "@/lib/media-dimensions";
import type { ClientQuotaUsage } from "@/lib/preset-client";
import { saveResultToAccountClient } from "@/lib/results-client";
import { useStudioTheme } from "@/lib/theme";
import { EditorPresetSection } from "./EditorPresetSection";
import { ForensicVerifyModal } from "./ForensicVerifyModal";
import {
  InteractiveWatermarkStage,
  type StageMediaSource,
} from "./InteractiveWatermarkStage";
import { useWatermarkSourceController } from "./useWatermarkSourceController";
import { WatermarkControlsPanel } from "./WatermarkControlsPanel";
import { WatermarkSourceControls } from "./WatermarkSourceControls";

export interface ImageEditorWorkspaceProps {
  initialConfig?: WatermarkConfig;
  initialPresetId?: string | null;
  quotaSummaryLabel?: string;
  autoSaveResults?: boolean;
  defaultOwnerTag?: string;
}

function formatBytesMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildOutputFilename(originalName: string, format: ExportImageFormat): string {
  const stem = originalName.replace(/\.[^.]+$/, "") || "watermark-studio";
  return `${stem}-watermarked.${format}`;
}

/**
 * Interactive Canvas API Image Watermark Editor rendered at `/editor`.
 */
export function ImageEditorWorkspace({
  initialConfig = DEFAULT_WATERMARK_CONFIG,
  initialPresetId = null,
  quotaSummaryLabel = "Kuota: 0 / 250 MB",
  autoSaveResults = false,
  defaultOwnerTag = "",
}: ImageEditorWorkspaceProps) {
  const { theme, toggleLightDark } = useStudioTheme();
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const exportBtnRef = useRef<SakugaButtonHandle | null>(null);
  const saveBtnRef = useRef<SakugaButtonHandle | null>(null);
  const [savingToAccount, setSavingToAccount] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const exportLockRef = useRef(false);
  const mountedRef = useRef(true);
  const mediaEpochRef = useRef(0);

  const [config, setConfig] = useState<WatermarkConfig>(() => ({
    ...initialConfig,
    forensicOwnerTag: initialConfig.forensicOwnerTag || defaultOwnerTag,
  }));
  const [zoomPercent, setZoomPercent] = useState(100);
  const [stickyFollow, setStickyFollow] = useState(true);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<StageMediaSource | null>(null);
  const [quotaLabel, setQuotaLabel] = useState(quotaSummaryLabel);

  const [statusState, setStatusState] = useState<
    "empty" | "ready" | "loading" | "success" | "error"
  >("empty");
  const [statusMessage, setStatusMessage] = useState<string>(
    "Drop atau pilih gambar JPG, PNG, atau WebP hingga 100 MB untuk memulai kanvas.",
  );
  const [exportInfo, setExportInfo] = useState<string | null>(null);

  const mediaUrlRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (mediaUrlRef.current) URL.revokeObjectURL(mediaUrlRef.current);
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

  const loadSourceImage = useCallback(async (file: File) => {
    if (exportLockRef.current) return;
    const check = validateSourceImageFile(file);
    if (!check.valid) {
      setStatusState("error");
      setStatusMessage(check.error ?? "File gambar tidak valid.");
      return;
    }

    const epoch = ++mediaEpochRef.current;
    try {
      const dims = await readImageBlobDimensions(file);
      if (!mountedRef.current || epoch !== mediaEpochRef.current) return;
      if (mediaUrlRef.current) URL.revokeObjectURL(mediaUrlRef.current);
      const nextUrl = URL.createObjectURL(file);
      mediaUrlRef.current = nextUrl;

      setSourceFile(file);
      setMediaPreview({
        kind: "image",
        url: nextUrl,
        width: dims.width,
        height: dims.height,
        filename: file.name,
        sizeLabel: formatBytesMb(file.size),
      });
      setStatusState("ready");
      setStatusMessage("Media siap. Pasang atau pilih watermark custom Anda.");
      setExportInfo(null);
    } catch {
      if (!mountedRef.current || epoch !== mediaEpochRef.current) return;
      setStatusState("error");
      setStatusMessage("Gambar gagal dibaca browser. Pastikan file tidak rusak.");
    }
  }, []);

  const handleQuotaLoaded = useCallback((usage: ClientQuotaUsage) => {
    const usedMb = (usage.used_bytes / (1024 * 1024)).toFixed(1);
    const totalMb = Math.round(usage.storage_quota_bytes / (1024 * 1024));
    setQuotaLabel(`Kuota: ${usedMb} / ${totalMb} MB`);
  }, []);

  const handleSourceFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void loadSourceImage(file);
    }
    event.target.value = "";
  };

  const handleDropOnStage = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (isExporting || savingToAccount) return;
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) {
      void loadSourceImage(dropped);
    }
  };

  const persistRenderedResultToAccount = useCallback(
    async (
      rendered: Awaited<ReturnType<typeof renderWatermarkedImage>>,
      currentFile: File,
    ) => {
      const mime =
        rendered.mimeType === "image/jpeg" || rendered.mimeType === "image/webp"
          ? rendered.mimeType
          : "image/png";

      const saved = await saveResultToAccountClient({
        mediaType: "image",
        originalFilename: currentFile.name,
        outputFormat: rendered.format,
        mimeType: mime,
        resultBlob: rendered.outputBlob,
        thumbnailBlob: rendered.thumbnailBlob,
        width: rendered.width,
        height: rendered.height,
        watermarkId: wm.activePresetId,
        configSnapshot: config,
      });
      handleQuotaLoaded(saved.usage);
      return saved;
    },
    [wm.activePresetId, config, handleQuotaLoaded],
  );

  const handleExport = async () => {
    if (exportLockRef.current) return;
    if (!sourceFile || !wm.watermarkBlob) {
      setStatusState("error");
      setStatusMessage(
        "Pilih gambar sumber dan watermark terlebih dahulu sebelum mengekspor.",
      );
      return;
    }

    exportLockRef.current = true;
    setIsExporting(true);
    setStatusState("loading");
    setStatusMessage(
      "Merender gambar resolusi penuh dan thumbnail WebP secara lokal di browser...",
    );

    try {
      const result = await renderWatermarkedImage(
        sourceFile,
        wm.watermarkBlob,
        config,
      );

      const downloadUrl = URL.createObjectURL(result.outputBlob);
      const outName = buildOutputFilename(sourceFile.name, result.format);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = outName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);

      exportBtnRef.current?.done(1.8);
      setExportInfo(outName);

      if (autoSaveResults) {
        try {
          await persistRenderedResultToAccount(result, sourceFile);
          setStatusState("success");
          setStatusMessage(
            `Export ${result.format.toUpperCase()} selesai (${result.width}x${result.height} px, ${formatBytesMb(result.outputBlob.size)}) dan tersimpan ke Riwayat Akun (retensi 30 hari).`,
          );
          return;
        } catch (saveError) {
          setStatusState("error");
          setStatusMessage(
            `File berhasil diunduh lokal (${outName}), namun gagal disimpan ke akun: ${saveError instanceof Error ? saveError.message : "Kuota penyimpanan akun penuh."}`,
          );
          return;
        }
      }

      setStatusState("success");
      setStatusMessage(
        `Export ${result.format.toUpperCase()} selesai (${result.width}x${result.height} px, ${formatBytesMb(result.outputBlob.size)}). File diunduh langsung dari browser.`,
      );
    } catch (error) {
      setStatusState("error");
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kegagalan saat merender gambar.",
      );
    } finally {
      exportLockRef.current = false;
      setIsExporting(false);
    }
  };

  const handleSaveToAccount = async () => {
    if (exportLockRef.current) return;
    if (!sourceFile || !wm.watermarkBlob) {
      setStatusState("error");
      setStatusMessage(
        "Pilih gambar sumber dan watermark sebelum menyimpan ke akun.",
      );
      return;
    }
    exportLockRef.current = true;
    setSavingToAccount(true);
    setStatusState("loading");
    setStatusMessage("Merender & menyimpan hasil + thumbnail WebP ke akun...");

    try {
      const rendered = await renderWatermarkedImage(
        sourceFile,
        wm.watermarkBlob,
        config,
      );
      await persistRenderedResultToAccount(rendered, sourceFile);
      saveBtnRef.current?.done(1.6);
      setStatusState("success");
      setStatusMessage(
        "Hasil & thumbnail WebP tersimpan di Riwayat Akun (masa simpan 30 hari).",
      );
    } catch (error) {
      setStatusState("error");
      setStatusMessage(
        error instanceof Error
          ? `${error.message} Unduhan lokal tetap tersedia kapan saja.`
          : "Gagal menyimpan ke akun. Unduhan lokal tetap tersedia.",
      );
    } finally {
      exportLockRef.current = false;
      setSavingToAccount(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <StudioTopbar
        theme={theme}
        onToggleTheme={toggleLightDark}
        rightSlot={
          <Link
            href="/history"
            className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 text-xs font-bold text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)]"
          >
            <span className="cel-mono">{quotaLabel}</span>
          </Link>
        }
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
              gambar). Geser dan ubah ukuran watermark langsung di kanvas.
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
            <Link
              href="/editor/video"
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-1.5 text-center text-xs font-bold leading-tight text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)] sm:flex-initial"
            >
              Buka Editor Video
            </Link>
            <Link
              href="/settings"
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3.5 py-1.5 text-center text-xs font-bold leading-tight text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)] sm:flex-initial"
            >
              Default Akun
            </Link>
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
              zoomPercent={zoomPercent}
              onZoomChange={setZoomPercent}
              onConfigInput={setConfig}
              onConfigCommit={setConfig}
              stickyFollow={stickyFollow}
              onStickyFollowChange={setStickyFollow}
              onPickMediaClick={() => {
                if (!isExporting && !savingToAccount) {
                  sourceInputRef.current?.click();
                }
              }}
            />

            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              {statusState === "empty" ? (
                <div
                  data-state="empty"
                  className="flex min-w-0 items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-sm"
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
                  className="flex min-w-0 items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-sm"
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
            className="grid min-w-0 gap-5 p-4 sm:p-5"
          >
            <div className="grid gap-3 border-b-2 border-[var(--vk-color-border)]/15 pb-4">
              <div className="flex flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                <h2 className="text-sm font-extrabold">
                  1. Media &amp; Watermark Custom
                </h2>
                <span className="cel-mono shrink-0 whitespace-nowrap text-[11px] text-[var(--vk-color-muted)] sm:text-xs">
                  PNG / JPG / WebP
                </span>
              </div>

              <input
                ref={sourceInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Upload file gambar sumber"
                onChange={handleSourceFileChange}
              />

              <div className="grid grid-cols-1 items-start gap-2 min-[360px]:grid-cols-2">
                <button
                  type="button"
                  disabled={isExporting || savingToAccount}
                  onClick={() => sourceInputRef.current?.click()}
                  className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-2 py-1.5 text-center text-[11px] font-extrabold leading-tight text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] transition-colors hover:bg-[var(--vk-color-surface-alt)] disabled:opacity-50 min-[390px]:text-xs sm:gap-1.5 sm:px-3"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Pilih Gambar</span>
                </button>
                <WatermarkSourceControls
                  controller={wm}
                  disabled={isExporting || savingToAccount || statusState === "loading"}
                  fileInputAriaLabel="Upload file watermark custom"
                />
              </div>

              <EditorPresetSection
                activePresetId={wm.activePresetId}
                currentWatermarkBlob={wm.watermarkBlob}
                currentWatermarkName={wm.watermarkPreview?.name}
                initialPresetIdToApply={initialPresetId}
                disabled={isExporting || savingToAccount}
                allowAutoApply={!wm.watermarkBlob}
                onApplyPreset={wm.handleSelectPreset}
                onPresetCreated={(created) => wm.markPresetActivated(created.id)}
                onQuotaLoaded={handleQuotaLoaded}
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
              disabled={isExporting || savingToAccount || statusState === "loading"}
            />

            <div className="grid gap-3">
              <h3 className="text-sm font-extrabold">
                5. Export &amp; Simpan Hasil
              </h3>

              <div className="grid gap-1.5">
                <label htmlFor="export-format" className="text-xs font-bold">
                  Format Output Gambar
                </label>
                <select
                  id="export-format"
                  disabled={isExporting || savingToAccount}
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

              <SakugaButton
                ref={exportBtnRef}
                variant="primary"
                fullWidth
                disabled={
                  isExporting || savingToAccount || statusState === "loading" || !sourceFile || !wm.watermarkBlob
                }
                onClick={handleExport}
              >
                {isExporting
                  ? "Merender Gambar..."
                  : "Export & Download Gambar"}
              </SakugaButton>

              <SakugaButton
                ref={saveBtnRef}
                variant="secondary"
                fullWidth
                disabled={
                  isExporting ||
                  savingToAccount ||
                  statusState === "loading" ||
                  !sourceFile ||
                  !wm.watermarkBlob
                }
                onClick={handleSaveToAccount}
              >
                {savingToAccount ? "Menyimpan ke Akun..." : "Simpan ke Akun"}
              </SakugaButton>

              <Link
                href="/history"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-4 text-xs font-extrabold text-[var(--vk-color-text)] no-underline"
              >
                Lihat Riwayat Hasil Tersimpan
              </Link>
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
