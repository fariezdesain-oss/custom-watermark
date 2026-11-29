"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Film, Image as ImageIcon } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  GuestUpgradeModal,
  type GuestUpgradeReason,
} from "@/components/auth/GuestUpgradeModal";
import {
  NbBadge,
  NbButton,
  NbField,
  NbInput,
  NbLinkButton,
  NbModal,
} from "@/components/ui";
import { DEFAULT_WATERMARK_CONFIG, type WatermarkConfig } from "@/core/domain";
import {
  evaluateVideoPerformanceWarnings,
  getFfmpegVideoEngine,
  readImageDimensions,
  readVideoMetadata,
  validateSourceVideoFile,
  validateWatermarkFile,
  type FfmpegVideoEngine,
} from "@/core/media";
import type { Dimensions } from "@/core/watermark";
import {
  consumeReuseConfigFromSession,
  saveWatermarkedResultToAccount,
} from "@/lib/results-client";
import { saveEditorConfigAsDefault } from "@/lib/settings-client";
import { EditorTopbarActions } from "./EditorTopbarActions";
import { InteractiveWatermarkStage } from "./InteractiveWatermarkStage";
import {
  WatermarkControlsPanel,
  type EditorPresetSummary,
} from "./WatermarkControlsPanel";
import { useEditorPresets } from "./useEditorPresets";

export interface VideoEditorClientProps {
  isAuthenticated: boolean;
  initialGuestMode?: boolean;
  initialConfig?: WatermarkConfig;
  initialAutoSave?: boolean;
  initialPresets?: EditorPresetSummary[];
  initialPresetId?: string;
  engineOverride?: FfmpegVideoEngine;
  readMetadataOverride?: (file: File) => Promise<{
    fileSizeBytes: number;
    durationSeconds: number;
    width: number;
    height: number;
  }>;
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function VideoEditorClient({
  isAuthenticated,
  initialGuestMode = false,
  initialConfig = DEFAULT_WATERMARK_CONFIG,
  initialAutoSave = false,
  initialPresets = [],
  initialPresetId,
  engineOverride,
  readMetadataOverride,
}: VideoEditorClientProps) {
  const isGuest = !isAuthenticated || initialGuestMode;
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [config, setConfig] = useState<WatermarkConfig>(() =>
    consumeReuseConfigFromSession(initialConfig),
  );
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDim, setVideoDim] = useState<Dimensions>({
    width: 640,
    height: 360,
  });
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [softWarnings, setSoftWarnings] = useState<string[]>([]);

  const [watermarkFile, setWatermarkFile] = useState<Blob | null>(null);
  const [watermarkUrl, setWatermarkUrl] = useState<string | null>(null);
  const [watermarkLabel, setWatermarkLabel] = useState("logo-contoh.png");
  const [watermarkDim, setWatermarkDim] = useState<Dimensions>({
    width: 240,
    height: 80,
  });

  const [renderState, setRenderState] = useState<
    "idle" | "loading" | "error" | "success"
  >("idle");
  const [renderMessage, setRenderMessage] = useState("");
  const [renderProgress, setRenderProgress] = useState(0);
  const [outputMp4Blob, setOutputMp4Blob] = useState<Blob | null>(null);
  const [outputMp4Url, setOutputMp4Url] = useState<string | null>(null);
  const [savingResult, setSavingResult] = useState(false);

  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [guestModalReason, setGuestModalReason] =
    useState<GuestUpgradeReason | null>(null);
  const [savePresetOpen, setSavePresetOpen] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState("");
  const [presetAsDefault, setPresetAsDefault] = useState(false);

  const {
    presets,
    activePresetId,
    setActivePresetId,
    savingPreset,
    selectPreset,
    saveCurrentAsPreset,
  } = useEditorPresets({
    isGuest,
    initialPresets,
    initialPresetId,
    onApplyWatermark: ({ blob, dims, label }) => {
      const nextUrl = URL.createObjectURL(blob);
      setWatermarkUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setWatermarkFile(blob);
      setWatermarkLabel(label);
      setWatermarkDim(dims);
    },
    onStatusChange: (nextState, message) => {
      setRenderState(nextState);
      setRenderMessage(message);
    },
  });

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (watermarkUrl) URL.revokeObjectURL(watermarkUrl);
    };
  }, [watermarkUrl]);

  useEffect(() => {
    return () => {
      if (outputMp4Url) URL.revokeObjectURL(outputMp4Url);
    };
  }, [outputMp4Url]);

  const handleVideoFileChange = async (file: File) => {
    const check = validateSourceVideoFile(file);
    if (!check.ok) {
      setRenderState("error");
      setRenderMessage(check.message);
      return;
    }

    try {
      const meta = readMetadataOverride
        ? await readMetadataOverride(file)
        : await readVideoMetadata(file);
      const warnings = evaluateVideoPerformanceWarnings(meta);
      const nextUrl = URL.createObjectURL(file);

      setVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setOutputMp4Blob(null);
      setOutputMp4Url((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setVideoFile(file);
      setVideoDim({ width: meta.width, height: meta.height });
      setDurationSeconds(meta.durationSeconds);
      setCurrentTime(0);
      setIsPlaying(false);
      setSoftWarnings(warnings);
      setRenderProgress(0);
      setRenderState("idle");
      setRenderMessage("");
    } catch {
      setRenderState("error");
      setRenderMessage("Gagal membaca metadata file video. Pastikan format MP4/WebM/MOV valid.");
    }
  };

  const handleWatermarkFileSelect = async (file: File) => {
    const check = validateWatermarkFile(file);
    if (!check.ok) {
      setRenderState("error");
      setRenderMessage(check.message);
      return;
    }

    try {
      const dims = await readImageDimensions(file);
      const nextUrl = URL.createObjectURL(file);
      setWatermarkUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setWatermarkFile(file);
      setWatermarkLabel(file.name);
      setWatermarkDim(dims);
      setActivePresetId(null);
      setRenderState("idle");
      setRenderMessage("");
    } catch {
      setRenderState("error");
      setRenderMessage("Gagal membaca file Watermark Custom.");
    }
  };

  const handleTogglePlay = async () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) {
      await videoEl.play();
      setIsPlaying(true);
    } else {
      videoEl.pause();
      setIsPlaying(false);
    }
  };

  const handleScrub = (nextSec: number) => {
    setCurrentTime(nextSec);
    if (videoRef.current) {
      videoRef.current.currentTime = nextSec;
    }
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportMp4 = async () => {
    if (!videoFile) {
      setRenderState("error");
      setRenderMessage("Pilih file video lokal (MP4/WebM/MOV) terlebih dahulu.");
      return;
    }
    if (!watermarkFile) {
      setRenderState("error");
      setRenderMessage("Unggah Watermark Custom (PNG/JPG/WebP) terlebih dahulu.");
      return;
    }

    const engine = engineOverride ?? getFfmpegVideoEngine();
    setRenderState("loading");
    setRenderProgress(0);
    setRenderMessage("Menyiapkan engine video lokal (/vendor/ffmpeg/)...");

    try {
      const result = await engine.renderWatermarkedVideo({
        videoFile,
        videoFilename: videoFile.name,
        videoDim,
        watermarkFile,
        config,
        onStatus: (msg) => setRenderMessage(msg),
        onProgress: (pct) => setRenderProgress(pct),
      });

      const nextOutUrl = URL.createObjectURL(result.blob);
      setOutputMp4Blob(result.blob);
      setOutputMp4Url((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextOutUrl;
      });
      setRenderProgress(100);
      if (initialAutoSave && !isGuest) {
        try {
          await saveWatermarkedResultToAccount({
            mediaType: "video",
            originalFilename: videoFile.name,
            outputFormat: "mp4",
            resultBlob: result.blob,
            thumbnailSource: videoRef.current,
            width: result.width,
            height: result.height,
            durationSeconds,
            watermarkId: activePresetId,
            configSnapshot: config,
          });
          setRenderState("success");
          setRenderMessage(
            `MP4 dirender (${result.width}x${result.height} px, ${formatBytes(result.blob.size)}), siap diunduh, dan otomatis disimpan ke Riwayat 30 hari.`,
          );
        } catch (saveErr) {
          setRenderState("success");
          setRenderMessage(
            `MP4 siap diunduh (${result.width}x${result.height} px, ${formatBytes(result.blob.size)}), namun simpan otomatis ke akun gagal: ${
              saveErr instanceof Error ? saveErr.message : "kuota penuh"
            }`,
          );
        }
      } else {
        setRenderState("success");
        setRenderMessage(
          `MP4 selesai dirender (${result.width}x${result.height} px, ${formatBytes(result.blob.size)}) dan siap diunduh.`
        );
      }
    } catch (err) {
      setRenderState("error");
      setRenderMessage(
        err instanceof Error ? err.message : "Gagal merender video MP4."
      );
    }
  };

  const handleAbort = () => {
    const engine = engineOverride ?? getFfmpegVideoEngine();
    engine.abort();
    setRenderState("error");
    setRenderProgress(0);
    setRenderMessage("Proses render video dibatalkan oleh pengguna.");
  };

  const handleDownloadMp4 = () => {
    if (!outputMp4Blob) return;
    const baseName = videoFile?.name.replace(/\.[^.]+$/, "") || "video-hasil";
    triggerDownload(outputMp4Blob, `${baseName}-watermark.mp4`);
  };

  const handleOpenSavePreset = () => {
    if (isGuest) {
      setGuestModalReason("preset");
      return;
    }
    if (!watermarkFile) {
      setRenderState("error");
      setRenderMessage(
        "Unggah Watermark Custom terlebih dahulu sebelum menyimpan preset.",
      );
      return;
    }
    setPresetNameInput(
      watermarkLabel.replace(/\.[^.]+$/, "") || "Watermark Video",
    );
    setSavePresetOpen(true);
  };

  const handleSaveToAccount = async () => {
    if (isGuest) {
      setGuestModalReason("result");
      return;
    }
    if (!outputMp4Blob) {
      setQuotaModalOpen(true);
      return;
    }

    setSavingResult(true);
    setRenderState("loading");
    setRenderMessage("Mengunggah video MP4 hasil & thumbnail ke storage privat...");
    try {
      const saved = await saveWatermarkedResultToAccount({
        mediaType: "video",
        originalFilename: videoFile?.name || "video-hasil.mp4",
        outputFormat: "mp4",
        resultBlob: outputMp4Blob,
        thumbnailSource: videoRef.current,
        width: videoDim.width,
        height: videoDim.height,
        durationSeconds,
        watermarkId: activePresetId,
        configSnapshot: config,
      });
      setRenderState("success");
      setRenderMessage(
        `Video "${saved.item.original_filename}" berhasil disimpan ke Riwayat 30 hari.`,
      );
    } catch (err) {
      setRenderState("error");
      setRenderMessage(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan video ke Riwayat Akun.",
      );
    } finally {
      setSavingResult(false);
    }
  };

  const handleSaveAsDefaultSettings = async () => {
    if (isGuest) {
      setGuestModalReason("settings");
      return;
    }
    setRenderState("loading");
    setRenderMessage("Menyimpan konfigurasi video saat ini sebagai Pengaturan Default...");
    try {
      await saveEditorConfigAsDefault({
        config,
        watermarkId: activePresetId,
      });
      setRenderState("success");
      setRenderMessage(
        "Konfigurasi watermark saat ini berhasil disimpan sebagai Pengaturan Default akun.",
      );
    } catch (err) {
      setRenderState("error");
      setRenderMessage(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan Pengaturan Default akun.",
      );
    }
  };

  return (
    <AppShell
      navItems={[
        { label: "Editor", href: "/editor", tone: "blue", active: true },
        { label: "Preset Saya", href: "/presets", tone: "purple" },
        { label: "Riwayat", href: "/history", tone: "pink" },
        { label: "Pengaturan", href: "/settings", tone: "green" },
      ]}
      navLabel="Navigasi ruang kerja"
      actions={
        <>
          <NbButton
            type="button"
            variant="purple"
            size="sm"
            onClick={() => setQuotaModalOpen(true)}
          >
            Info Kuota
          </NbButton>
          <EditorTopbarActions
            isAuthenticated={isAuthenticated}
            onOpenGuestInfo={
              isGuest ? () => setGuestModalReason("result") : undefined
            }
          />
        </>
      }
      footerText="Custom Watermark · Editor Video Client-Side (FFmpeg.wasm Tertanam)"
      footerLinks={[
        { label: "Editor Gambar", href: "/editor" },
        { label: "Preset Saya", href: "/presets" },
        { label: "Riwayat", href: "/history" },
        { label: "Pengaturan", href: "/settings" },
      ]}
    >
      <div className="cw-page-head">
        <div className="cw-page-head__copy">
          <h1>Editor Watermark Video</h1>
          <p>
            Tempelkan Watermark Custom di seluruh durasi video menjadi MP4 langsung di
            browser memakai FFmpeg.wasm tertanam (<code>/vendor/ffmpeg/</code>).
          </p>
        </div>
        <div className="nb-row">
          <NbButton type="button" variant="green" onClick={handleOpenSavePreset}>
            Simpan sebagai Preset
          </NbButton>
          <NbLinkButton href="/presets" variant="purple">
            Galeri Preset
          </NbLinkButton>
        </div>
      </div>

      <nav className="cw-mode-tabs" aria-label="Pilih mode media">
        <Link
          href={isGuest ? "/editor?guest=1" : "/editor"}
          className="cw-mode-tab"
        >
          <ImageIcon size={18} strokeWidth={2.5} aria-hidden="true" />
          <span>Gambar (Canvas API)</span>
        </Link>
        <Link
          href={isGuest ? "/editor/video?guest=1" : "/editor/video"}
          className="cw-mode-tab"
          data-tab-tone="purple"
          aria-current="page"
        >
          <Film size={18} strokeWidth={2.5} aria-hidden="true" />
          <span>Video (FFmpeg.wasm)</span>
        </Link>
      </nav>

      <div className="nb-alert--warning mb-6" role="status">
        <AlertTriangle
          size={22}
          strokeWidth={2.5}
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-[var(--vk-color-warning)]"
        />
        <div>
          <strong>Catatan Performa Perangkat (Peringatan Lembut): </strong>
          {softWarnings.length > 0 ? (
            <span>{softWarnings.join(" ")}</span>
          ) : (
            <span>
              Video berukuran di atas 100 MB, berdurasi lebih dari 3 menit, atau
              beresolusi di atas 1080p memerlukan RAM lebih besar dan waktu render lebih
              lama di HP Android maupun laptop.
            </span>
          )}
        </div>
      </div>

      <div className="cw-workspace">
        <section aria-labelledby="judul-kanvas-video">
          <h2 id="judul-kanvas-video" className="mb-3 text-xl">
            Pratinjau Pemutar Video &amp; Overlay
          </h2>

          <div className="cw-file-strip cw-file-strip--purple">
            <div>
              <div className="nb-row mb-1 gap-2">
                <strong className="nb-display">
                  {videoFile ? videoFile.name : "reel-katalog-contoh.mp4"}
                </strong>
                {!videoFile ? (
                  <NbBadge variant="purple">Data contoh</NbBadge>
                ) : (
                  <NbBadge variant="green">Siap render MP4</NbBadge>
                )}
              </div>
              <span className="cw-tabular text-xs text-[var(--vk-color-muted)]">
                {videoFile
                  ? `${videoDim.width} x ${videoDim.height} px · Durasi ${formatDuration(durationSeconds)} · ${formatBytes(videoFile.size)}`
                  : "1920 x 1080 px · Durasi 01:42 · Data contoh · Format MP4/WebM/MOV"}
              </span>
            </div>

            <div className="nb-field min-w-[220px]">
              <label htmlFor="upload-media-video" className="nb-label text-xs">
                Pilih Media Sumber Video
              </label>
              <input
                id="upload-media-video"
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                className="nb-input p-1.5 text-sm"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleVideoFileChange(file);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void handleVideoFileChange(dropped);
            }}
          >
            <InteractiveWatermarkStage
              mediaDim={videoDim}
              watermarkDim={watermarkDim}
              watermarkPreviewUrl={watermarkUrl}
              config={config}
              onConfigChange={setConfig}
            >
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                playsInline
                onTimeUpdate={(e) =>
                  setCurrentTime(e.currentTarget.currentTime || 0)
                }
                onEnded={() => setIsPlaying(false)}
                style={{
                  display: "block",
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  background: "#161616",
                }}
              />
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 640 360"
                width="640"
                height="360"
                role="img"
                aria-label="Pratinjau bingkai pemutar video 16:9 dengan overlay Watermark Custom"
                style={{ display: "block", width: "100%", height: "100%" }}
              >
                <rect x="0" y="0" width="640" height="360" fill="#212832" />
                <rect
                  x="52"
                  y="38"
                  width="536"
                  height="284"
                  fill="#FBF9F3"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <rect
                  x="84"
                  y="68"
                  width="220"
                  height="224"
                  fill="#6FA8FF"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <circle
                  cx="194"
                  cy="180"
                  r="42"
                  fill="#FF7AB6"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <rect
                  x="328"
                  y="68"
                  width="228"
                  height="122"
                  fill="#5EE0A0"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <path
                  d="M352 170 L414 108 L466 150 L504 122 L536 170 Z"
                  fill="#FFFFFF"
                  stroke="#161616"
                  strokeWidth="2.5"
                />
                <line
                  x1="328"
                  y1="214"
                  x2="532"
                  y2="214"
                  stroke="#161616"
                  strokeWidth="5"
                />
                <line
                  x1="328"
                  y1="238"
                  x2="492"
                  y2="238"
                  stroke="#4F4B43"
                  strokeWidth="4"
                />
              </svg>
            )}
            </InteractiveWatermarkStage>
          </div>

          <div className="cw-video-transport">
            <NbButton
              type="button"
              variant="blue"
              size="sm"
              disabled={!videoUrl}
              onClick={() => void handleTogglePlay()}
            >
              {isPlaying ? "Jeda" : "Putar / Jeda"}
            </NbButton>
            <div className="nb-field min-w-[180px] flex-1">
              <label htmlFor="scrubber-video" className="nb-label text-xs">
                Posisi Waktu (
                <span className="cw-tabular">
                  {formatDuration(currentTime)} /{" "}
                  {formatDuration(durationSeconds || 102)}
                </span>
                )
              </label>
              <input
                id="scrubber-video"
                type="range"
                min={0}
                max={Math.max(1, Math.floor(durationSeconds || 102))}
                value={Math.floor(currentTime)}
                disabled={!videoUrl}
                className="nb-input cw-range-input"
                onChange={(e) => handleScrub(Number(e.target.value))}
              />
            </div>
            <span className="cw-tabular text-xs text-[var(--vk-color-muted)]">
              Watermark aktif 00:00 sampai {formatDuration(durationSeconds || 102)}
            </span>
          </div>

          <section className="cw-export-bar" aria-label="Render dan export MP4">
            <div className="min-w-[240px] flex-1">
              <div className="nb-row mb-2 justify-between">
                <strong className="nb-display text-sm">
                  Engine Lokal: /vendor/ffmpeg/ (Cache Storage)
                </strong>
                <span className="cw-tabular text-xs font-bold">
                  Progres Render: {renderProgress}%
                </span>
              </div>
              <div
                className="cw-video-progress"
                role="progressbar"
                aria-valuenow={renderProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progres render video MP4"
              >
                <span style={{ width: `${renderProgress}%` }} />
              </div>
            </div>

            <div className="nb-row">
              <NbButton
                type="button"
                variant="primary"
                disabled={renderState === "loading"}
                onClick={() => void handleExportMp4()}
              >
                {renderState === "loading" ? "Merender MP4..." : "Export MP4"}
              </NbButton>
              <NbButton
                type="button"
                variant="pink"
                disabled={renderState !== "loading"}
                onClick={handleAbort}
              >
                Batalkan Proses
              </NbButton>
              <NbButton
                type="button"
                variant="white"
                disabled={!outputMp4Blob}
                onClick={handleDownloadMp4}
              >
                Download MP4
              </NbButton>
              <NbButton
                type="button"
                variant="blue"
                disabled={savingResult || renderState === "loading"}
                onClick={() => void handleSaveToAccount()}
              >
                {savingResult ? "Menyimpan..." : "Simpan ke Akun"}
              </NbButton>
            </div>
          </section>

          {outputMp4Url ? (
            <div className="cw-state-box mt-4" data-state="success">
              <strong>Pratinjau Hasil MP4 Siap Diunduh</strong>
              <video
                src={outputMp4Url}
                controls
                playsInline
                style={{
                  width: "100%",
                  maxHeight: "280px",
                  background: "#161616",
                  border: "2px solid var(--nb-ink)",
                }}
              />
            </div>
          ) : null}

          {renderState !== "idle" ? (
            <div
              className="cw-state-box mt-4"
              data-state={renderState}
              role={renderState === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              <strong>
                {renderState === "loading"
                  ? "Memproses Video di Browser"
                  : renderState === "error"
                    ? "Render Dibatalkan atau Gagal"
                    : "MP4 Siap Diunduh dari Browser"}
              </strong>
              <span>{renderMessage}</span>
            </div>
          ) : null}
        </section>

        <WatermarkControlsPanel
          config={config}
          onChange={setConfig}
          watermarkLabel={watermarkLabel}
          onWatermarkFileSelect={(f) => void handleWatermarkFileSelect(f)}
          onOpenSavePreset={handleOpenSavePreset}
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={(id) => void selectPreset(id)}
          onMakeDefault={() => void handleSaveAsDefaultSettings()}
          headerTone="pink"
          isGuest={isGuest}
        />
      </div>

      <GuestUpgradeModal
        open={guestModalReason !== null}
        reason={guestModalReason ?? "result"}
        nextPath="/editor/video"
        onClose={() => setGuestModalReason(null)}
      />

      <NbModal
        open={quotaModalOpen}
        onClose={() => setQuotaModalOpen(false)}
        title="Batas Simpan Video & Kuota Akun"
        footer={
          <>
            <NbButton
              type="button"
              variant="white"
              onClick={() => setQuotaModalOpen(false)}
            >
              Tutup
            </NbButton>
            <NbLinkButton href="/history" variant="purple">
              Kelola Riwayat
            </NbLinkButton>
          </>
        }
      >
        <p className="mb-3 text-sm">
          Setiap akun memiliki Kuota Penyimpanan 250 MB dengan retensi 30 hari dan batas
          ukuran simpan per hasil (maks 100 MB di R2/B2, atau sesuai batas paket gratis
          storage).
        </p>
        <p className="m-0 text-sm">
          Bila kuota penuh, Anda tetap bisa menekan Download MP4 secara lokal, lalu
          menghapus file lama di Riwayat untuk mengosongkan ruang.
        </p>
      </NbModal>

      <NbModal
        open={savePresetOpen}
        onClose={() => !savingPreset && setSavePresetOpen(false)}
        title="Simpan sebagai Preset Watermark"
        footer={
          <>
            <NbButton
              type="button"
              variant="white"
              disabled={savingPreset}
              onClick={() => setSavePresetOpen(false)}
            >
              Batal
            </NbButton>
            <NbButton
              type="button"
              variant="green"
              disabled={savingPreset}
              onClick={() => {
                void saveCurrentAsPreset({
                  watermarkFile,
                  watermarkDim,
                  name: presetNameInput || watermarkLabel,
                  setAsDefault: presetAsDefault,
                }).then((ok) => {
                  if (ok) setSavePresetOpen(false);
                });
              }}
            >
              {savingPreset ? "Menyimpan..." : "Simpan ke Preset Saya"}
            </NbButton>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <NbField id="f-vid-preset-nama" label="Nama Preset Baru">
            <NbInput
              id="f-vid-preset-nama"
              type="text"
              placeholder="Misal: Logo Video Reel"
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
            />
          </NbField>
          <label className="nb-check">
            <input
              type="checkbox"
              className="nb-check-input"
              checked={presetAsDefault}
              onChange={(e) => setPresetAsDefault(e.target.checked)}
            />
            <span>Jadikan Preset Default saat membuka editor</span>
          </label>
        </div>
      </NbModal>
    </AppShell>
  );
}

