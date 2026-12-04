"use client";

import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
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
  SakugaProgress,
  type SakugaProgressHandle,
} from "@/components/sakuga/SakugaProgress";
import {
  DEFAULT_WATERMARK_CONFIG,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import {
  evaluateVideoAdvisory,
  getSharedVideoEngine,
  validateSourceVideoFile,
} from "@/core/media/ffmpeg-engine";
import type { ClientQuotaUsage } from "@/lib/preset-client";
import {
  captureVideoWebpThumbnail,
  saveResultToAccountClient,
} from "@/lib/results-client";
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

export interface VideoEditorWorkspaceProps {
  initialConfig?: WatermarkConfig;
  initialPresetId?: string | null;
  quotaSummaryLabel?: string;
  autoSaveResults?: boolean;
  defaultOwnerTag?: string;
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

/**
 * Client-side Video Watermark Editor at `/editor/video` using self-hosted FFmpeg.wasm.
 */
export function VideoEditorWorkspace({
  initialConfig = DEFAULT_WATERMARK_CONFIG,
  initialPresetId = null,
  quotaSummaryLabel = "Kuota: 0 / 250 MB",
  autoSaveResults = false,
  defaultOwnerTag = "",
}: VideoEditorWorkspaceProps) {
  const { theme, toggleLightDark } = useStudioTheme();
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const exportBtnRef = useRef<SakugaButtonHandle | null>(null);
  const progressBarRef = useRef<SakugaProgressHandle | null>(null);
  const pendingRenderRef = useRef<{
    blob: Blob;
    videoFile: File;
    width: number | null;
    height: number | null;
    durationSeconds: number | null;
    watermarkId: string | null;
    configSnapshot: WatermarkConfig;
  } | null>(null);
  const finalizeTimerRef = useRef<number | null>(null);
  const renderLockRef = useRef(false);
  const cancelRequestedRef = useRef(false);
  const renderEpochRef = useRef(0);
  const videoEpochRef = useRef(0);
  const mountedRef = useRef(true);
  const [savingToAccount, setSavingToAccount] = useState(false);
  const [renderedMeta, setRenderedMeta] = useState<{
    blob: Blob;
    videoFile: File;
    width: number | null;
    height: number | null;
    durationSeconds: number | null;
    watermarkId: string | null;
    configSnapshot: WatermarkConfig;
  } | null>(null);

  const [config, setConfig] = useState<WatermarkConfig>(() => ({
    ...initialConfig,
    forensicOwnerTag: initialConfig.forensicOwnerTag || defaultOwnerTag,
  }));
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [stickyFollow, setStickyFollow] = useState(true);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [mediaPreview, setMediaPreview] = useState<StageMediaSource | null>(null);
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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      getSharedVideoEngine().cancel();
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      if (finalizeTimerRef.current !== null) {
        window.clearTimeout(finalizeTimerRef.current);
      }
    };
  }, []);

  const invalidateRenderedVideo = useCallback(() => {
    pendingRenderRef.current = null;
    setRenderedVideoBlob(null);
    setRenderedMeta(null);
    setProgressPercent(0);
  }, []);

  const wm = useWatermarkSourceController({
    uploadReadyMessage: "Watermark siap ditempelkan ke seluruh durasi video.",
    presetReadyMessage: (name) => `Preset "${name}" siap dipakai pada video.`,
    onStatusLoading: (message) => {
      setStatusState("loading");
      setStatusMessage(message);
    },
    onStatusReady: (message) => {
      invalidateRenderedVideo();
      setStatusState("ready");
      setStatusMessage(message);
    },
    onStatusError: (message) => {
      setStatusState("error");
      setStatusMessage(message);
    },
  });

  const handleVideoSelected = useCallback(async (file: File) => {
    if (renderLockRef.current) return;
    const check = validateSourceVideoFile(file);
    if (!check.valid) {
      setStatusState("error");
      setStatusMessage(check.error ?? "File video tidak valid.");
      return;
    }

    const epoch = ++videoEpochRef.current;
    try {
      const meta = await readVideoMetadata(file);
      if (!mountedRef.current || epoch !== videoEpochRef.current) return;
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
      invalidateRenderedVideo();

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
      if (!mountedRef.current || epoch !== videoEpochRef.current) return;
      setStatusState("error");
      setStatusMessage("Gagal membaca metadata video di browser.");
    }
  }, [invalidateRenderedVideo]);

  const handleStageDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (isRendering || savingToAccount) return;
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) {
      void handleVideoSelected(dropped);
    }
  };

  const handleConfigChange = useCallback(
    (next: WatermarkConfig) => {
      setConfig(next);
      invalidateRenderedVideo();
    },
    [invalidateRenderedVideo],
  );

  const handleQuotaLoaded = useCallback((usage: ClientQuotaUsage) => {
    const usedMb = (usage.used_bytes / (1024 * 1024)).toFixed(1);
    const totalMb = Math.round(usage.storage_quota_bytes / (1024 * 1024));
    setQuotaLabel(`Kuota: ${usedMb} / ${totalMb} MB`);
  }, []);

  const saveVideoBlobToAccount = useCallback(
    async (snapshot: {
      blob: Blob;
      videoFile: File;
      width: number | null;
      height: number | null;
      durationSeconds: number | null;
      watermarkId: string | null;
      configSnapshot: WatermarkConfig;
    }) => {
      const thumbBlob = await captureVideoWebpThumbnail(
        videoPreviewRef.current,
        400,
        wm.watermarkBlob && snapshot.width && snapshot.height
          ? {
              watermarkBlob: wm.watermarkBlob,
              config: snapshot.configSnapshot,
            }
          : undefined,
      );
      const saved = await saveResultToAccountClient({
        mediaType: "video",
        originalFilename: snapshot.videoFile.name,
        outputFormat: "mp4",
        mimeType: "video/mp4",
        resultBlob: snapshot.blob,
        thumbnailBlob: thumbBlob,
        width: snapshot.width,
        height: snapshot.height,
        durationSeconds: snapshot.durationSeconds,
        watermarkId: snapshot.watermarkId,
        configSnapshot: snapshot.configSnapshot,
      });
      handleQuotaLoaded(saved.usage);
      return saved;
    },
    [handleQuotaLoaded, wm.watermarkBlob],
  );

  const handleSaveVideoToAccount = async () => {
    if (!renderedMeta) {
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
      await saveVideoBlobToAccount(renderedMeta);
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
    if (!pending || !mountedRef.current) return;
    pendingRenderRef.current = null;
    if (finalizeTimerRef.current !== null) {
      window.clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }

    renderLockRef.current = false;
    setRenderedVideoBlob(pending.blob);
    setRenderedMeta(pending);
    setIsRendering(false);
    exportBtnRef.current?.done(1.8);

    if (autoSaveResults) {
      setSavingToAccount(true);
      setStatusState("loading");
      setStatusMessage(
        `Export MP4 selesai (${formatMb(pending.blob.size)}). Menyimpan otomatis ke Riwayat Akun...`,
      );
      try {
        await saveVideoBlobToAccount(pending);
        if (!mountedRef.current) return;
        setStatusState("success");
        setStatusMessage(
          `Export MP4 selesai (${formatMb(pending.blob.size)}) dan tersimpan ke Riwayat Akun. Klik Download MP4 untuk unduh lokal.`,
        );
        return;
      } catch (saveError) {
        if (!mountedRef.current) return;
        setStatusState("error");
        setStatusMessage(
          `Export MP4 lokal siap (${formatMb(pending.blob.size)}), namun gagal simpan ke akun: ${saveError instanceof Error ? saveError.message : "Kuota penuh."}`,
        );
        return;
      } finally {
        if (mountedRef.current) {
          setSavingToAccount(false);
        }
      }
    }

    setStatusState("success");
    setStatusMessage(
      `Export MP4 selesai (${formatMb(pending.blob.size)}). Klik Download MP4 untuk mengunduh langsung.`,
    );
  }, [autoSaveResults, saveVideoBlobToAccount]);

  const handleRenderVideo = async () => {
    if (renderLockRef.current) return;
    if (!videoFile || !mediaPreview || !wm.watermarkBlob) {
      setStatusState("error");
      setStatusMessage(
        "Pilih file video sumber dan watermark sebelum memulai render MP4.",
      );
      return;
    }

    const engine = getSharedVideoEngine();
    const myEpoch = ++renderEpochRef.current;
    renderLockRef.current = true;
    cancelRequestedRef.current = false;
    pendingRenderRef.current = null;
    setRenderedMeta(null);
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

    const snapshotConfig = config;
    const snapshotWidth = mediaPreview.width;
    const snapshotHeight = mediaPreview.height;
    const snapshotDuration = durationSec > 0 ? Math.round(durationSec) : null;
    const snapshotWatermarkId = wm.activePresetId;
    const snapshotVideoFile = videoFile;

    try {
      const rendered = await engine.processVideoWatermark({
        videoFile: snapshotVideoFile,
        videoWidth: snapshotWidth,
        videoHeight: snapshotHeight,
        watermarkFile: wm.watermarkBlob,
        config: snapshotConfig,
        onProgress: (nextPct) => {
          if (!mountedRef.current || myEpoch !== renderEpochRef.current) return;
          setProgressPercent(Math.min(99, nextPct));
          progressBarRef.current?.set(Math.min(0.99, nextPct / 100));
        },
        onStatus: (msg) => {
          if (!mountedRef.current || myEpoch !== renderEpochRef.current) return;
          setStatusMessage(msg);
        },
      });

      if (!mountedRef.current || myEpoch !== renderEpochRef.current) return;

      pendingRenderRef.current = {
        blob: rendered.outputBlob,
        videoFile: snapshotVideoFile,
        width: snapshotWidth,
        height: snapshotHeight,
        durationSeconds: snapshotDuration,
        watermarkId: snapshotWatermarkId,
        configSnapshot: snapshotConfig,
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
      if (!mountedRef.current || myEpoch !== renderEpochRef.current) return;
      renderLockRef.current = false;
      pendingRenderRef.current = null;
      progressBarRef.current?.reset();
      setProgressPercent(0);
      setIsRendering(false);
      setStatusState("error");
      setStatusMessage(
        cancelRequestedRef.current
          ? "Render video dibatalkan dan worker FFmpeg telah dihentikan."
          : error instanceof Error
            ? error.message
            : "Proses render video gagal atau dibatalkan.",
      );
    }
  };

  const handleCancelRender = () => {
    cancelRequestedRef.current = true;
    renderEpochRef.current += 1;
    renderLockRef.current = false;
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
              href="/editor"
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 py-1.5 text-center text-xs font-bold leading-tight text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)] sm:flex-initial"
            >
              Kembali ke Editor Gambar
            </Link>
          </div>
        </div>

        <div
          data-state="warning"
          className="mb-5 flex items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3.5 text-xs sm:text-sm"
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

        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_372px] lg:items-start lg:gap-5">
          <div
            className={`max-lg:contents lg:grid lg:min-w-0 lg:gap-4 ${
              stickyFollow ? "lg:sticky lg:top-[84px] lg:z-20" : ""
            }`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleStageDrop}
          >
            <InteractiveWatermarkStage
              media={mediaPreview}
              watermark={wm.watermarkPreview}
              config={config}
              zoomPercent={zoomPercent}
              onZoomChange={setZoomPercent}
              onConfigInput={handleConfigChange}
              onConfigCommit={handleConfigChange}
              videoRef={videoPreviewRef}
              stickyFollow={stickyFollow}
              onStickyFollowChange={setStickyFollow}
              emptyTitle="Belum ada video dipilih"
              emptyDescription="Pilih file video MP4, WebM, atau MOV lokal untuk menampilkan preview dengan overlay watermark."
              onPickMediaClick={() => {
                if (!isRendering && !savingToAccount) {
                  videoInputRef.current?.click();
                }
              }}
            />

            <CelMotionCard immediate className="grid min-w-0 gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                <span className="cel-badge">
                  Durasi Penuh 00:00 s.d. {formatDuration(durationSec)}
                </span>
                <span className="cel-mono text-[11px] font-semibold text-[var(--vk-color-muted)] sm:text-xs">
                  <span className="hidden sm:inline">
                    Overlay aktif sepanjang durasi ·{" "}
                  </span>
                  Engine: /vendor/ffmpeg/
                </span>
              </div>

              <div className="flex min-w-0 items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <strong className="text-sm font-extrabold">
                    Status Render MP4 (FFmpeg.wasm Client-Side)
                  </strong>
                  <p className="mt-0.5 break-words text-xs text-[var(--vk-color-muted)]">
                    {statusMessage}
                  </p>
                </div>
                {!isRendering && progressPercent === 0 ? (
                  <span className="cel-mono shrink-0 text-sm font-extrabold">0%</span>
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
                      ? "pt-3"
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

              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                <button
                  type="button"
                  disabled={!isRendering}
                  onClick={handleCancelRender}
                  className="order-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-surface)] px-3 py-1.5 text-center text-xs font-extrabold leading-tight text-[var(--vk-color-danger)] disabled:opacity-45 sm:order-1"
                >
                  Batalkan Proses
                </button>

                <button
                  type="button"
                  disabled={!renderedVideoBlob}
                  onClick={handleDownloadMp4}
                  className="order-1 inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-primary)] px-3 py-1.5 text-center text-xs font-extrabold leading-tight text-[#1D1A4A] shadow-[3px_3px_0_var(--sk-soft)] disabled:opacity-45 sm:order-2"
                >
                  Download MP4
                </button>
                <button
                  type="button"
                  disabled={!renderedVideoBlob || savingToAccount || isRendering}
                  onClick={handleSaveVideoToAccount}
                  className="order-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 py-1.5 text-center text-xs font-extrabold leading-tight text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] transition-transform hover:-translate-y-0.5 disabled:opacity-45 disabled:hover:translate-y-0 sm:order-3"
                >
                  {savingToAccount ? "Menyimpan..." : "Simpan ke Akun"}
                </button>
                <Link
                  href="/history"
                  className="order-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 py-1.5 text-center text-xs font-bold leading-tight text-[var(--vk-color-text)] no-underline sm:order-4"
                >
                  Lihat Riwayat
                </Link>
              </div>
            </CelMotionCard>

            {statusState === "error" ? (
              <div
                data-state="error"
                role="alert"
                className="flex min-w-0 items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 p-3.5 text-sm text-[var(--vk-color-danger)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{statusMessage}</span>
              </div>
            ) : statusState === "loading" ? (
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
            ) : statusState === "success" ? (
              <div
                data-state="success"
                role="status"
                className="flex min-w-0 items-start gap-2.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-3.5 text-sm"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
                  aria-hidden="true"
                />
                <span className="min-w-0 break-words">{statusMessage}</span>
              </div>
            ) : null}
          </div>

          <CelMotionCard
            as="aside"
            immediate
            hoverStyle="none"
            ariaLabel="Panel kontrol watermark video"
            className="grid min-w-0 gap-5 p-4 sm:p-5"
          >
            <div className="grid gap-3 border-b-2 border-[var(--vk-color-border)]/15 pb-4">
              <div className="flex flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                <h2 className="text-sm font-extrabold">
                  1. Video &amp; Watermark Custom
                </h2>
                <span className="cel-mono shrink-0 whitespace-nowrap text-[11px] text-[var(--vk-color-muted)] sm:text-xs">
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

              <div className="grid grid-cols-1 items-start gap-2 min-[360px]:grid-cols-2">
                <button
                  type="button"
                  disabled={isRendering || savingToAccount}
                  onClick={() => videoInputRef.current?.click()}
                  className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-2 py-1.5 text-center text-[11px] font-extrabold leading-tight text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] transition-colors hover:bg-[var(--vk-color-surface-alt)] disabled:opacity-50 min-[390px]:text-xs sm:gap-1.5 sm:px-3"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Pilih Video</span>
                </button>
                <WatermarkSourceControls
                  controller={wm}
                  disabled={isRendering || savingToAccount}
                  fileInputAriaLabel="Upload logo watermark video"
                />
              </div>

              <EditorPresetSection
                activePresetId={wm.activePresetId}
                currentWatermarkBlob={wm.watermarkBlob}
                currentWatermarkName={wm.watermarkPreview?.name}
                initialPresetIdToApply={initialPresetId}
                disabled={isRendering || savingToAccount}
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
              onConfigInput={handleConfigChange}
              onConfigCommit={handleConfigChange}
              showVideoMotion
              defaultOwnerTag={defaultOwnerTag}
              disabled={isRendering || savingToAccount}
            />

            <div className="grid gap-3">
              <h3 className="text-sm font-extrabold">
                5. Export Video MP4
              </h3>
              <p className="text-xs text-[var(--vk-color-muted)]">
                Batas simpan ke akun maksimal 100 MB per file hasil di bucket
                privat R2/B2. Unduh lokal tetap tersedia untuk ukuran berapa
                pun.
              </p>

              <SakugaButton
                ref={exportBtnRef}
                variant="primary"
                fullWidth
                disabled={
                  isRendering || savingToAccount || !videoFile || !wm.watermarkBlob
                }
                onClick={handleRenderVideo}
              >
                {isRendering ? "Merender Video MP4..." : "Export Video MP4"}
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
