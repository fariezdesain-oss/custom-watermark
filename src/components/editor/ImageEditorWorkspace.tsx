"use client";

import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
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
  validateWatermarkImageFile,
  type ExportImageFormat,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import { renderWatermarkedImage } from "@/core/media/canvas-engine";
import type { ClientPresetItem, ClientQuotaUsage } from "@/lib/preset-client";
import { saveResultToAccountClient } from "@/lib/results-client";
import { useStudioTheme } from "@/lib/theme";
import { EditorPresetSection } from "./EditorPresetSection";
import {
  InteractiveWatermarkStage,
  type StageMediaSource,
  type StageWatermarkAsset,
} from "./InteractiveWatermarkStage";
import { WatermarkControlsPanel } from "./WatermarkControlsPanel";

export interface ImageEditorWorkspaceProps {
  initialConfig?: WatermarkConfig;
  initialPresetId?: string | null;
  quotaSummaryLabel?: string;
  autoSaveResults?: boolean;
}

function formatBytesMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readImageDimensions(
  blob: Blob,
): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(blob);
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close();
    return dims;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gagal membaca dimensi gambar."));
    };
    img.src = url;
  });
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
}: ImageEditorWorkspaceProps) {
  const { theme, toggleLightDark } = useStudioTheme();
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const watermarkInputRef = useRef<HTMLInputElement | null>(null);
  const exportBtnRef = useRef<SakugaButtonHandle | null>(null);
  const saveBtnRef = useRef<SakugaButtonHandle | null>(null);
  const [savingToAccount, setSavingToAccount] = useState(false);

  const [config, setConfig] = useState<WatermarkConfig>(initialConfig);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<StageMediaSource | null>(null);
  const [watermarkBlob, setWatermarkBlob] = useState<Blob | null>(null);
  const [watermarkPreview, setWatermarkPreview] =
    useState<StageWatermarkAsset | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [quotaLabel, setQuotaLabel] = useState(quotaSummaryLabel);

  const [statusState, setStatusState] = useState<
    "empty" | "ready" | "loading" | "success" | "error"
  >("empty");
  const [statusMessage, setStatusMessage] = useState<string>(
    "Drop atau pilih gambar JPG, PNG, atau WebP hingga 100 MB untuk memulai kanvas.",
  );
  const [exportInfo, setExportInfo] = useState<string | null>(null);

  const mediaUrlRef = useRef<string | null>(null);
  const wmUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (mediaUrlRef.current) URL.revokeObjectURL(mediaUrlRef.current);
      if (wmUrlRef.current) URL.revokeObjectURL(wmUrlRef.current);
    };
  }, []);

  const loadSourceImage = useCallback(async (file: File) => {
    const check = validateSourceImageFile(file);
    if (!check.valid) {
      setStatusState("error");
      setStatusMessage(check.error ?? "File gambar tidak valid.");
      return;
    }

    try {
      const dims = await readImageDimensions(file);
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
      setStatusState("error");
      setStatusMessage("Gambar gagal dibaca browser. Pastikan file tidak rusak.");
    }
  }, []);

  const loadWatermarkFile = useCallback(async (file: File) => {
    const check = validateWatermarkImageFile(file);
    if (!check.valid) {
      setStatusState("error");
      setStatusMessage(check.error ?? "File watermark tidak valid.");
      return;
    }

    try {
      const dims = await readImageDimensions(file);
      if (wmUrlRef.current) URL.revokeObjectURL(wmUrlRef.current);
      const nextUrl = URL.createObjectURL(file);
      wmUrlRef.current = nextUrl;

      setActivePresetId(null);
      setWatermarkBlob(file);
      setWatermarkPreview({
        url: nextUrl,
        width: dims.width,
        height: dims.height,
        name: file.name,
      });
      setStatusState("ready");
      setStatusMessage("Watermark siap disesuaikan langsung di kanvas pratinjau.");
    } catch {
      setStatusState("error");
      setStatusMessage("Logo watermark gagal dimuat di browser.");
    }
  }, []);

  const handleSelectPreset = useCallback(
    async (preset: ClientPresetItem) => {
      setStatusState("loading");
      setStatusMessage(`Memuat preset "${preset.name}"...`);
      try {
        const res = await fetch(preset.preview_url);
        if (!res.ok) throw new Error("Fetch failed");
        const blob = await res.blob();
        if (wmUrlRef.current) URL.revokeObjectURL(wmUrlRef.current);
        const objectUrl = URL.createObjectURL(blob);
        wmUrlRef.current = objectUrl;

        setActivePresetId(preset.id);
        setWatermarkBlob(blob);
        setWatermarkPreview({
          url: objectUrl,
          width: preset.width,
          height: preset.height,
          name: preset.name,
        });
        setStatusState("ready");
        setStatusMessage(`Preset "${preset.name}" aktif pada kanvas.`);
      } catch {
        setStatusState("error");
        setStatusMessage("Gagal mengambil preset watermark dari storage akun.");
      }
    },
    [],
  );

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

  const handleWatermarkFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void loadWatermarkFile(file);
    }
    event.target.value = "";
  };

  const handleDropOnStage = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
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
        watermarkId: activePresetId,
        configSnapshot: config,
      });
      handleQuotaLoaded(saved.usage);
      return saved;
    },
    [activePresetId, config, handleQuotaLoaded],
  );

  const handleExport = async () => {
    if (!sourceFile || !watermarkBlob) {
      setStatusState("error");
      setStatusMessage(
        "Pilih gambar sumber dan logo watermark terlebih dahulu sebelum mengekspor.",
      );
      return;
    }

    setStatusState("loading");
    setStatusMessage(
      "Merender gambar resolusi penuh dan thumbnail WebP secara lokal di browser...",
    );

    try {
      const result = await renderWatermarkedImage(
        sourceFile,
        watermarkBlob,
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
          saveBtnRef.current?.done(1.8);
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
    }
  };

  const handleSaveToAccount = async () => {
    if (!sourceFile || !watermarkBlob) {
      setStatusState("error");
      setStatusMessage(
        "Pilih gambar sumber dan logo watermark sebelum menyimpan ke akun.",
      );
      return;
    }
    setSavingToAccount(true);
    setStatusState("loading");
    setStatusMessage("Merender & menyimpan hasil + thumbnail WebP ke akun...");

    try {
      const rendered = await renderWatermarkedImage(
        sourceFile,
        watermarkBlob,
        config,
      );
      await persistRenderedResultToAccount(rendered, sourceFile);
      saveBtnRef.current?.done(1.8);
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

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/editor/video"
              className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 text-xs font-bold text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)]"
            >
              Buka Editor Video
            </Link>
            <Link
              href="/settings"
              className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3.5 text-xs font-bold text-[var(--vk-color-text)] no-underline"
            >
              Default Akun
            </Link>
          </div>
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_372px]">
          <div
            className="grid gap-4"
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDropOnStage}
          >
            <InteractiveWatermarkStage
              media={mediaPreview}
              watermark={watermarkPreview}
              config={config}
              zoomPercent={zoomPercent}
              onZoomChange={setZoomPercent}
              onConfigInput={setConfig}
              onConfigCommit={setConfig}
              onPickMediaClick={() => sourceInputRef.current?.click()}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              {statusState === "empty" ? (
                <div
                  data-state="empty"
                  className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-sm"
                >
                  <ImagePlus className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Area kosong:</strong> {statusMessage}
                  </span>
                </div>
              ) : null}

              {statusState === "loading" ? (
                <div
                  data-state="loading"
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-sm"
                >
                  <Loader2
                    className="mt-0.5 h-4 w-4 shrink-0 animate-spin"
                    aria-hidden="true"
                  />
                  <span>{statusMessage}</span>
                </div>
              ) : null}

              {statusState === "error" ? (
                <div
                  data-state="error"
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 p-3.5 text-sm text-[var(--vk-color-danger)] sm:col-span-2"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{statusMessage}</span>
                </div>
              ) : null}

              {statusState === "ready" || statusState === "success" ? (
                <div
                  data-state="success"
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-3.5 text-sm sm:col-span-2"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
                    aria-hidden="true"
                  />
                  <div>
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
            hoverStyle="glow"
            ariaLabel="Panel kontrol watermark"
            className="grid gap-5 p-5"
          >
            <div className="grid gap-3 border-b-2 border-[var(--vk-color-border)]/15 pb-4">
              <div className="flex items-center justify-between gap-2">
                <ScrollWordHeading as="h2" className="text-sm font-extrabold">
                  1. Media &amp; Watermark Custom
                </ScrollWordHeading>
                <span className="cel-mono text-xs text-[var(--vk-color-muted)]">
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
              <input
                ref={watermarkInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label="Upload file watermark custom"
                onChange={handleWatermarkFileChange}
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => sourceInputRef.current?.click()}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 text-xs font-extrabold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pilih Gambar</span>
                </button>
                <button
                  type="button"
                  onClick={() => watermarkInputRef.current?.click()}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 text-xs font-extrabold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Logo</span>
                </button>
              </div>

              <EditorPresetSection
                activePresetId={activePresetId}
                currentWatermarkBlob={watermarkBlob}
                currentWatermarkName={watermarkPreview?.name}
                initialPresetIdToApply={initialPresetId}
                onApplyPreset={handleSelectPreset}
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
              disabled={statusState === "loading"}
            />

            <div className="grid gap-3">
              <ScrollWordHeading as="h3" className="text-sm font-extrabold">
                4. Export &amp; Simpan Hasil
              </ScrollWordHeading>

              <div className="grid gap-1.5">
                <label htmlFor="export-format" className="text-xs font-bold">
                  Format Output Gambar
                </label>
                <select
                  id="export-format"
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
                  statusState === "loading" || !sourceFile || !watermarkBlob
                }
                onClick={handleExport}
              >
                {statusState === "loading"
                  ? "Merender Gambar..."
                  : "Export & Download Gambar"}
              </SakugaButton>

              <SakugaButton
                ref={saveBtnRef}
                variant="secondary"
                fullWidth
                disabled={
                  savingToAccount ||
                  statusState === "loading" ||
                  !sourceFile ||
                  !watermarkBlob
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
    </div>
  );
}
