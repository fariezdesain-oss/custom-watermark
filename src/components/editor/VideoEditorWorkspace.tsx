"use client";

import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Upload,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { StudioTopbar } from "@/components/layout/StudioTopbar";
import { CelMotionCard } from "@/components/motion/CelMotionCard";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import {
  SakugaButton,
  type SakugaButtonHandle,
} from "@/components/sakuga/SakugaButton";
import {
  SakugaProgress,
  type SakugaProgressHandle,
} from "@/components/sakuga/SakugaProgress";
import {
  DEFAULT_WATERMARK_CONFIG,
  validateWatermarkImageFile,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import {
  evaluateVideoAdvisory,
  getSharedVideoEngine,
  validateSourceVideoFile,
} from "@/core/media/ffmpeg-engine";
import type { ClientPresetItem, ClientQuotaUsage } from "@/lib/preset-client";
import {
  captureVideoWebpThumbnail,
  saveResultToAccountClient,
} from "@/lib/results-client";
import { useStudioTheme } from "@/lib/theme";
import { EditorPresetSection } from "./EditorPresetSection";
import {
  InteractiveWatermarkStage,
  type StageMediaSource,
  type StageWatermarkAsset,
} from "./InteractiveWatermarkStage";
import { WatermarkControlsPanel } from "./WatermarkControlsPanel";

export interface VideoEditorWorkspaceProps {
  initialConfig?: WatermarkConfig;
  initialPresetId?: string | null;
  quotaSummaryLabel?: string;
  autoSaveResults?: boolean;
}

function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readVideoMetadata(
  file: Blob,
): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const dims = {
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
      };
      URL.revokeObjectURL(url);
      resolve(dims);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Metadata video gagal dibaca browser."));
    };
    video.src = url;
  });
}

async function readLogoDimensions(
  file: Blob,
): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(file);
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close();
    return dims;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gagal membaca ukuran watermark."));
    };
    img.src = url;
  });
}

/**
 * Client-side Video Watermark Editor at `/editor/video` using self-hosted FFmpeg.wasm.
 */
export function VideoEditorWorkspace({
  initialConfig = DEFAULT_WATERMARK_CONFIG,
  initialPresetId = null,
  quotaSummaryLabel = "Kuota: 0 / 250 MB",
  autoSaveResults = false,
}: VideoEditorWorkspaceProps) {
  const { theme, toggleLightDark } = useStudioTheme();
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const watermarkInputRef = useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const exportBtnRef = useRef<SakugaButtonHandle | null>(null);
  const progressBarRef = useRef<SakugaProgressHandle | null>(null);
  const pendingRenderRef = useRef<{ blob: Blob; videoFile: File } | null>(null);
  const finalizeTimerRef = useRef<number | null>(null);
  const [savingToAccount, setSavingToAccount] = useState(false);

  const [config, setConfig] = useState<WatermarkConfig>(initialConfig);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [mediaPreview, setMediaPreview] = useState<StageMediaSource | null>(null);
  const [watermarkBlob, setWatermarkBlob] = useState<Blob | null>(null);
  const [watermarkPreview, setWatermarkPreview] =
    useState<StageWatermarkAsset | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [quotaLabel, setQuotaLabel] = useState(quotaSummaryLabel);

  const [advisoryWarnings, setAdvisoryWarnings] = useState<string[]>([]);
  const [progressPercent, setProgressPercent] = useState(0);
  const [isRendering, setIsRendering] = useState(false);
  const [statusState, setStatusState] = useState<
    "empty" | "ready" | "loading" | "success" | "error"
  >("empty");
  const [statusMessage, setStatusMessage] = useState<string>(
    "Pilih file video MP4, WebM, atau MOV dari perangkat untuk menampilkan pratinjau.",
  );
  const [renderedVideoBlob, setRenderedVideoBlob] = useState<Blob | null>(null);

  const videoUrlRef = useRef<string | null>(null);
  const wmUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      if (wmUrlRef.current) URL.revokeObjectURL(wmUrlRef.current);
      if (finalizeTimerRef.current !== null) {
        window.clearTimeout(finalizeTimerRef.current);
      }
    };
  }, []);

  const handleVideoSelected = useCallback(async (file: File) => {
    const check = validateSourceVideoFile(file);
    if (!check.valid) {
      setStatusState("error");
      setStatusMessage(check.error ?? "File video tidak valid.");
      return;
    }

    try {
      const meta = await readVideoMetadata(file);
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      const nextUrl = URL.createObjectURL(file);
      videoUrlRef.current = nextUrl;

      setVideoFile(file);
      setDurationSec(meta.duration);
      setMediaPreview({
        kind: "video",
        url: nextUrl,
        width: meta.width,
        height: meta.height,
        filename: file.name,
        sizeLabel: formatMb(file.size),
      });
      setRenderedVideoBlob(null);
      setProgressPercent(0);

      const advisory = evaluateVideoAdvisory({
        sizeBytes: file.size,
        durationSeconds: meta.duration,
        width: meta.width,
        height: meta.height,
      });
      setAdvisoryWarnings(advisory.warnings);

      setStatusState("ready");
      setStatusMessage(
        "Video siap. Sesuaikan overlay watermark lalu tekan Export Video MP4.",
      );
    } catch {
      setStatusState("error");
      setStatusMessage("Gagal membaca metadata video di browser.");
    }
  }, []);

  const handleWatermarkSelected = useCallback(async (file: File) => {
    const check = validateWatermarkImageFile(file);
    if (!check.valid) {
      setStatusState("error");
      setStatusMessage(check.error ?? "Logo watermark tidak valid.");
      return;
    }

    try {
      const dims = await readLogoDimensions(file);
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
      setStatusMessage("Watermark siap ditempelkan ke seluruh durasi video.");
    } catch {
      setStatusState("error");
      setStatusMessage("Gagal memuat logo watermark.");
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
        setStatusMessage(`Preset "${preset.name}" siap dipakai pada video.`);
      } catch {
        setStatusState("error");
        setStatusMessage("Gagal memuat preset watermark dari akun.");
      }
    },
    [],
  );

  const handleQuotaLoaded = useCallback((usage: ClientQuotaUsage) => {
    const usedMb = (usage.used_bytes / (1024 * 1024)).toFixed(1);
    const totalMb = Math.round(usage.storage_quota_bytes / (1024 * 1024));
    setQuotaLabel(`Kuota: ${usedMb} / ${totalMb} MB`);
  }, []);

  const saveVideoBlobToAccount = useCallback(
    async (mp4Blob: Blob, currentVideoFile: File) => {
      const thumbBlob = await captureVideoWebpThumbnail(videoPreviewRef.current);
      const saved = await saveResultToAccountClient({
        mediaType: "video",
        originalFilename: currentVideoFile.name,
        outputFormat: "mp4",
        mimeType: "video/mp4",
        resultBlob: mp4Blob,
        thumbnailBlob: thumbBlob,
        width: mediaPreview?.width ?? null,
        height: mediaPreview?.height ?? null,
        durationSeconds: durationSec > 0 ? Math.round(durationSec) : null,
        watermarkId: activePresetId,
        configSnapshot: config,
      });
      handleQuotaLoaded(saved.usage);
      return saved;
    },
    [
      activePresetId,
      config,
      durationSec,
      handleQuotaLoaded,
      mediaPreview?.height,
      mediaPreview?.width,
    ],
  );

  const handleSaveVideoToAccount = async () => {
    if (!renderedVideoBlob || !videoFile) {
      setStatusState("error");
      setStatusMessage(
        "Render video MP4 terlebih dahulu sebelum menyimpannya ke akun.",
      );
      return;
    }
    setSavingToAccount(true);
    setStatusState("loading");
    setStatusMessage("Mengunggah video MP4 & thumbnail WebP ke akun...");
    try {
      await saveVideoBlobToAccount(renderedVideoBlob, videoFile);
      setStatusState("success");
      setStatusMessage(
        "Video MP4 tersimpan di Riwayat Akun (masa simpan 30 hari).",
      );
    } catch (error) {
      setStatusState("error");
      setStatusMessage(
        error instanceof Error
          ? `${error.message} Klik Download MP4 untuk menyimpan langsung ke perangkat Anda.`
          : "Gagal menyimpan video ke akun. Download MP4 lokal tetap tersedia.",
      );
    } finally {
      setSavingToAccount(false);
    }
  };

  const finalizeCompletedRender = useCallback(async () => {
    const pending = pendingRenderRef.current;
    if (!pending) return;
    pendingRenderRef.current = null;
    if (finalizeTimerRef.current !== null) {
      window.clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }

    setRenderedVideoBlob(pending.blob);
    setIsRendering(false);
    exportBtnRef.current?.done(1.8);

    if (autoSaveResults) {
      try {
        await saveVideoBlobToAccount(pending.blob, pending.videoFile);
        setStatusState("success");
        setStatusMessage(
          `Export MP4 selesai (${formatMb(pending.blob.size)}) dan tersimpan ke Riwayat Akun. Klik Download MP4 untuk unduh lokal.`,
        );
        return;
      } catch (saveError) {
        setStatusState("error");
        setStatusMessage(
          `Export MP4 lokal siap (${formatMb(pending.blob.size)}), namun gagal simpan ke akun: ${saveError instanceof Error ? saveError.message : "Kuota penuh."}`,
        );
        return;
      }
    }

    setStatusState("success");
    setStatusMessage(
      `Export MP4 selesai (${formatMb(pending.blob.size)}). Klik Download MP4 untuk mengunduh langsung.`,
    );
  }, [autoSaveResults, saveVideoBlobToAccount]);

  const handleRenderVideo = async () => {
    if (!videoFile || !mediaPreview || !watermarkBlob) {
      setStatusState("error");
      setStatusMessage(
        "Pilih file video sumber dan logo watermark sebelum memulai render MP4.",
      );
      return;
    }

    const engine = getSharedVideoEngine();
    pendingRenderRef.current = null;
    if (finalizeTimerRef.current !== null) {
      window.clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }
    progressBarRef.current?.reset();
    setIsRendering(true);
    setProgressPercent(2);
    progressBarRef.current?.set(0.02);
    setRenderedVideoBlob(null);
    setStatusState("loading");
    setStatusMessage(
      "Memuat engine /vendor/ffmpeg/ secara lokal (lazy-load + Cache Storage)...",
    );

    try {
      const rendered = await engine.processVideoWatermark({
        videoFile,
        videoWidth: mediaPreview.width,
        videoHeight: mediaPreview.height,
        watermarkFile: watermarkBlob,
        config,
        onProgress: (nextPct) => {
          setProgressPercent(nextPct);
          progressBarRef.current?.set(nextPct / 100);
        },
        onStatus: setStatusMessage,
      });

      pendingRenderRef.current = {
        blob: rendered.outputBlob,
        videoFile,
      };
      setProgressPercent(100);
      progressBarRef.current?.set(1);
      setStatusMessage("Menyelesaikan animasi render MP4...");

      if (
        typeof window === "undefined" ||
        !window.customElements?.get("sakuga-progress")
      ) {
        await finalizeCompletedRender();
        return;
      }

      finalizeTimerRef.current = window.setTimeout(() => {
        void finalizeCompletedRender();
      }, 3500);
    } catch (error) {
      pendingRenderRef.current = null;
      progressBarRef.current?.reset();
      setProgressPercent(0);
      setIsRendering(false);
      setStatusState("error");
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Proses render video gagal atau dibatalkan.",
      );
    }
  };

  const handleCancelRender = () => {
    const engine = getSharedVideoEngine();
    engine.cancel();
    pendingRenderRef.current = null;
    if (finalizeTimerRef.current !== null) {
      window.clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }
    progressBarRef.current?.reset();
    setIsRendering(false);
    setProgressPercent(0);
    setStatusState("error");
    setStatusMessage("Render video dibatalkan dan worker FFmpeg telah dihentikan.");
  };

  const handleDownloadMp4 = () => {
    if (!renderedVideoBlob || !videoFile) return;
    const stem = videoFile.name.replace(/\.[^.]+$/, "") || "video-watermarked";
    const url = URL.createObjectURL(renderedVideoBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${stem}-watermarked.mp4`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const onVideoInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleVideoSelected(file);
    e.target.value = "";
  };

  const onWatermarkInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleWatermarkSelected(file);
    e.target.value = "";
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
              Editor Watermark Video
            </ScrollWordHeading>
            <p className="mt-1 text-sm text-[var(--vk-color-muted)]">
              Menempelkan watermark di seluruh durasi video menjadi MP4 langsung
              di browser memakai FFmpeg.wasm tertanam (/vendor/ffmpeg/).
            </p>
          </div>

          <Link
            href="/editor"
            className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 text-xs font-bold text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)]"
          >
            Kembali ke Editor Gambar
          </Link>
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_372px]">
          <div className="grid gap-4">
            <div
              data-state="warning"
              className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-xs sm:text-sm"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-warning)]"
                aria-hidden="true"
              />
              <div>
                <strong>Peringatan performa perangkat (opsional):</strong>{" "}
                {advisoryWarnings.length > 0
                  ? advisoryWarnings.join(" ")
                  : "Video beresolusi di atas 4K, berukuran di atas 500 MB, atau berdurasi di atas 10 menit memakan RAM dan waktu proses lebih lama di perangkat standar. Anda tetap bebas memproses dan mengunduh ekspor lokal tanpa batas ukuran keras."}
              </div>
            </div>

            <InteractiveWatermarkStage
              media={mediaPreview}
              watermark={watermarkPreview}
              config={config}
              zoomPercent={zoomPercent}
              onZoomChange={setZoomPercent}
              onConfigInput={setConfig}
              onConfigCommit={setConfig}
              videoRef={videoPreviewRef}
              emptyTitle="Belum ada video dipilih"
              emptyDescription="Pilih file video MP4, WebM, atau MOV lokal untuk menampilkan preview dengan overlay watermark."
              onPickMediaClick={() => videoInputRef.current?.click()}
            />

            <CelMotionCard immediate className="grid gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="cel-badge">
                  Durasi Penuh 00:00 s.d. {formatDuration(durationSec)}
                </span>
                <span className="cel-mono font-semibold text-[var(--vk-color-muted)]">
                  Overlay aktif sepanjang durasi · Engine: /vendor/ffmpeg/
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <strong className="text-sm font-extrabold">
                    Status Render MP4 (FFmpeg.wasm Client-Side)
                  </strong>
                  <p className="mt-0.5 text-xs text-[var(--vk-color-muted)]">
                    {statusMessage}
                  </p>
                </div>
                {!isRendering && progressPercent === 0 ? (
                  <span className="cel-mono text-sm font-extrabold">0%</span>
                ) : null}
              </div>

              <div>
                {!isRendering && progressPercent === 0 ? (
                  <div
                    aria-hidden="true"
                    className="h-3 overflow-hidden rounded-full border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)]"
                  >
                    <div className="h-full w-0 rounded-full bg-[var(--sk-acc)]" />
                  </div>
                ) : null}

                <div
                  className={
                    isRendering || progressPercent > 0
                      ? "pt-4 pb-1"
                      : "pointer-events-none h-0 overflow-hidden opacity-0"
                  }
                >
                  <SakugaProgress
                    ref={progressBarRef}
                    compact
                    label="Progres render video MP4"
                    value={progressPercent / 100}
                    doneLabel="Selesai ✓"
                    onDone={() => {
                      void finalizeCompletedRender();
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={!isRendering}
                  onClick={handleCancelRender}
                  className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-surface)] px-3.5 text-xs font-extrabold text-[var(--vk-color-danger)] disabled:opacity-45"
                >
                  Batalkan Proses
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!renderedVideoBlob}
                    onClick={handleDownloadMp4}
                    className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-primary)] px-4 text-xs font-extrabold text-[#1D1A4A] shadow-[3px_3px_0_var(--sk-soft)] disabled:opacity-45"
                  >
                    Download MP4
                  </button>
                  <button
                    type="button"
                    disabled={!renderedVideoBlob || savingToAccount || isRendering}
                    onClick={handleSaveVideoToAccount}
                    className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-4 text-xs font-extrabold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] transition-transform hover:-translate-y-0.5 disabled:opacity-45 disabled:hover:translate-y-0"
                  >
                    {savingToAccount ? "Menyimpan..." : "Simpan ke Akun"}
                  </button>
                  <Link
                    href="/history"
                    className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3.5 text-xs font-bold text-[var(--vk-color-text)] no-underline"
                  >
                    Lihat Riwayat
                  </Link>
                </div>
              </div>
            </CelMotionCard>

            {statusState === "error" ? (
              <div
                data-state="error"
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 p-3.5 text-sm text-[var(--vk-color-danger)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            ) : statusState === "loading" ? (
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
            ) : statusState === "success" ? (
              <div
                data-state="success"
                role="status"
                className="flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-3.5 text-sm"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
                  aria-hidden="true"
                />
                <span>{statusMessage}</span>
              </div>
            ) : null}
          </div>

          <CelMotionCard
            as="aside"
            immediate
            hoverStyle="glow"
            ariaLabel="Panel kontrol watermark video"
            className="grid gap-5 p-5"
          >
            <div className="grid gap-3 border-b-2 border-[var(--vk-color-border)]/15 pb-4">
              <div className="flex items-center justify-between gap-2">
                <ScrollWordHeading as="h2" className="text-sm font-extrabold">
                  1. Video &amp; Watermark Custom
                </ScrollWordHeading>
                <span className="cel-mono text-xs text-[var(--vk-color-muted)]">
                  MP4 / WebM / MOV
                </span>
              </div>

              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                className="sr-only"
                aria-label="Upload file video sumber"
                onChange={onVideoInputChange}
              />
              <input
                ref={watermarkInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label="Upload logo watermark video"
                onChange={onWatermarkInputChange}
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 text-xs font-extrabold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pilih Video</span>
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
              disabled={isRendering}
            />

            <div className="grid gap-3">
              <ScrollWordHeading as="h3" className="text-sm font-extrabold">
                4. Export Video MP4
              </ScrollWordHeading>
              <p className="text-xs text-[var(--vk-color-muted)]">
                Batas simpan ke akun maksimal 100 MB per file hasil di bucket
                privat R2/B2. Unduh lokal tetap tersedia untuk ukuran berapa
                pun.
              </p>

              <SakugaButton
                ref={exportBtnRef}
                variant="primary"
                fullWidth
                disabled={isRendering || !videoFile || !watermarkBlob}
                onClick={handleRenderVideo}
              >
                {isRendering ? "Merender Video MP4..." : "Export Video MP4"}
              </SakugaButton>
            </div>
          </CelMotionCard>
        </div>
      </main>
    </div>
  );
}
