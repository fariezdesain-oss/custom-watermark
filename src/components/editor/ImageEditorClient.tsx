"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Film, Image as ImageIcon } from "lucide-react";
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
import {
  DEFAULT_WATERMARK_CONFIG,
  type ImageExportFormat,
  type WatermarkConfig,
} from "@/core/domain";
import {
  readImageDimensions,
  renderWatermarkedImage,
  validateSourceImageFile,
  validateWatermarkFile,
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

export interface ImageEditorClientProps {
  isAuthenticated: boolean;
  initialGuestMode?: boolean;
  initialConfig?: WatermarkConfig;
  initialFormat?: ImageExportFormat;
  initialAutoSave?: boolean;
  initialPresets?: EditorPresetSummary[];
  initialPresetId?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImageEditorClient({
  isAuthenticated,
  initialGuestMode = false,
  initialConfig = DEFAULT_WATERMARK_CONFIG,
  initialFormat = "png",
  initialAutoSave = false,
  initialPresets = [],
  initialPresetId,
}: ImageEditorClientProps) {
  const isGuest = !isAuthenticated || initialGuestMode;

  const [config, setConfig] = useState<WatermarkConfig>(() =>
    consumeReuseConfigFromSession(initialConfig),
  );
  const [outputFormat, setOutputFormat] =
    useState<ImageExportFormat>(initialFormat);
  const [jpgQuality, setJpgQuality] = useState(88);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceDim, setSourceDim] = useState<Dimensions>({
    width: 640,
    height: 400,
  });

  const [watermarkFile, setWatermarkFile] = useState<Blob | null>(null);
  const [watermarkUrl, setWatermarkUrl] = useState<string | null>(null);
  const [watermarkLabel, setWatermarkLabel] = useState("logo-contoh.png");
  const [watermarkDim, setWatermarkDim] = useState<Dimensions>({
    width: 240,
    height: 80,
  });

  const [status, setStatus] = useState<"idle" | "loading" | "error" | "success">(
    "idle"
  );
  const [statusMessage, setStatusMessage] = useState("");
  const [lastExportedResult, setLastExportedResult] = useState<{
    blob: Blob;
    width: number;
    height: number;
    filename: string;
  } | null>(null);
  const [savingResult, setSavingResult] = useState(false);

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
      setStatus(nextState);
      setStatusMessage(message);
    },
  });

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (watermarkUrl) URL.revokeObjectURL(watermarkUrl);
    };
  }, [watermarkUrl]);

  const handleSourceFileChange = async (file: File) => {
    const check = validateSourceImageFile(file);
    if (!check.ok) {
      setStatus("error");
      setStatusMessage(check.message);
      return;
    }

    try {
      const dims = await readImageDimensions(file);
      const nextUrl = URL.createObjectURL(file);
      setSourceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setSourceFile(file);
      setSourceDim(dims);
      setLastExportedResult(null);
      setStatus("idle");
      setStatusMessage("");
    } catch {
      setStatus("error");
      setStatusMessage("Gagal membaca dimensi file gambar. Coba file lain.");
    }
  };

  const handleWatermarkFileSelect = async (file: File) => {
    const check = validateWatermarkFile(file);
    if (!check.ok) {
      setStatus("error");
      setStatusMessage(check.message);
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
      setStatus("idle");
      setStatusMessage("");
    } catch {
      setStatus("error");
      setStatusMessage("Gagal membaca file Watermark Custom.");
    }
  };

  const handleOpenSavePreset = () => {
    if (isGuest) {
      setGuestModalReason("preset");
      return;
    }
    if (!watermarkFile) {
      setStatus("error");
      setStatusMessage(
        "Unggah Watermark Custom terlebih dahulu sebelum menyimpan preset.",
      );
      return;
    }
    setPresetNameInput(
      watermarkLabel.replace(/\.[^.]+$/, "") || "Watermark Saya",
    );
    setSavePresetOpen(true);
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

  const handleExport = async () => {
    if (!sourceFile) {
      setStatus("error");
      setStatusMessage("Pilih file Media Sumber gambar terlebih dahulu sebelum export.");
      return;
    }
    if (!watermarkFile) {
      setStatus("error");
      setStatusMessage("Unggah Watermark Custom (PNG/JPG/WebP) terlebih dahulu.");
      return;
    }

    setStatus("loading");
    setStatusMessage("Merender Canvas resolusi penuh di browser...");
    try {
      const result = await renderWatermarkedImage({
        sourceFile,
        watermarkFile,
        config,
        outputFormat,
        quality: jpgQuality / 100,
      });

      const exported = {
        blob: result.blob,
        width: result.width,
        height: result.height,
        filename: sourceFile.name,
      };
      setLastExportedResult(exported);
      const baseName = sourceFile.name.replace(/\.[^.]+$/, "") || "hasil";
      triggerDownload(result.blob, `${baseName}-watermark.${outputFormat}`);

      if (initialAutoSave && !isGuest) {
        try {
          await saveWatermarkedResultToAccount({
            mediaType: "image",
            originalFilename: sourceFile.name,
            outputFormat,
            resultBlob: result.blob,
            thumbnailSource: result.blob,
            width: result.width,
            height: result.height,
            watermarkId: activePresetId,
            configSnapshot: config,
          });
          setStatus("success");
          setStatusMessage(
            `Gambar dirender (${result.width}x${result.height} px, ${formatBytes(result.blob.size)}), diunduh langsung, dan otomatis disimpan ke Riwayat 30 hari.`,
          );
        } catch (saveErr) {
          setStatus("success");
          setStatusMessage(
            `Unduhan lokal berhasil, namun simpan otomatis ke akun gagal: ${
              saveErr instanceof Error ? saveErr.message : "kuota penuh"
            }`,
          );
        }
      } else {
        setStatus("success");
        setStatusMessage(
          `Gambar berhasil dirender (${result.width}x${result.height} px, ${formatBytes(result.blob.size)}) dan diunduh langsung.`
        );
      }
    } catch (err) {
      setStatus("error");
      setStatusMessage(
        err instanceof Error ? err.message : "Gagal merender gambar di Canvas."
      );
    }
  };

  const handleOpenSaveResult = async () => {
    if (isGuest) {
      setGuestModalReason("result");
      return;
    }
    if (!lastExportedResult) {
      setStatus("error");
      setStatusMessage("Tekan Export & Download terlebih dahulu sebelum menyimpan hasil.");
      return;
    }

    setSavingResult(true);
    setStatus("loading");
    setStatusMessage("Mengunggah hasil watermark & thumbnail WebP ke storage privat...");
    try {
      const saved = await saveWatermarkedResultToAccount({
        mediaType: "image",
        originalFilename: lastExportedResult.filename,
        outputFormat,
        resultBlob: lastExportedResult.blob,
        thumbnailSource: lastExportedResult.blob,
        width: lastExportedResult.width,
        height: lastExportedResult.height,
        watermarkId: activePresetId,
        configSnapshot: config,
      });
      setStatus("success");
      setStatusMessage(
        `Hasil "${saved.item.original_filename}" berhasil disimpan ke Riwayat Akun (retensi ${saved.item.days_remaining} hari).`,
      );
    } catch (err) {
      setStatus("error");
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan hasil ke Riwayat Akun.",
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
    setStatus("loading");
    setStatusMessage("Menyimpan konfigurasi editor saat ini sebagai Pengaturan Default...");
    try {
      await saveEditorConfigAsDefault({
        config,
        imageFormat: outputFormat,
        watermarkId: activePresetId,
      });
      setStatus("success");
      setStatusMessage(
        "Konfigurasi watermark saat ini berhasil disimpan sebagai Pengaturan Default akun.",
      );
    } catch (err) {
      setStatus("error");
      setStatusMessage(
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
        <EditorTopbarActions
          isAuthenticated={isAuthenticated}
          onOpenGuestInfo={isGuest ? () => setGuestModalReason("result") : undefined}
        />
      }
      footerText="Custom Watermark · Editor Gambar Client-Side (Canvas API)"
      footerLinks={[
        { label: "Editor Video", href: "/editor/video" },
        { label: "Preset Saya", href: "/presets" },
        { label: "Riwayat", href: "/history" },
        { label: "Pengaturan", href: "/settings" },
      ]}
    >
      <div className="cw-page-head">
        <div className="cw-page-head__copy">
          <h1>Editor Watermark Gambar</h1>
          <p>
            Proses Media Sumber gambar hingga 100 MB langsung di browser memakai Canvas
            API, lalu unduh dalam format JPG, PNG, atau WebP.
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
          aria-current="page"
        >
          <ImageIcon size={18} strokeWidth={2.5} aria-hidden="true" />
          <span>Gambar (Canvas API)</span>
        </Link>
        <Link
          href={isGuest ? "/editor/video?guest=1" : "/editor/video"}
          className="cw-mode-tab"
          data-tab-tone="purple"
        >
          <Film size={18} strokeWidth={2.5} aria-hidden="true" />
          <span>Video (FFmpeg.wasm)</span>
        </Link>
      </nav>

      <div className="cw-workspace">
        <section aria-labelledby="judul-kanvas-gambar">
          <h2 id="judul-kanvas-gambar" className="mb-3 text-xl">
            Kanvas Pratinjau Langsung
          </h2>

          <div className="cw-file-strip">
            <div>
              <div className="nb-row mb-1 gap-2">
                <strong className="nb-display">
                  {sourceFile ? sourceFile.name : "katalog-produk-contoh.jpg"}
                </strong>
                {!sourceFile ? (
                  <NbBadge variant="blue">Data contoh</NbBadge>
                ) : (
                  <NbBadge variant="green">Siap diproses</NbBadge>
                )}
              </div>
              <span className="cw-tabular text-xs text-[var(--vk-color-muted)]">
                {sourceFile
                  ? `${sourceDim.width} x ${sourceDim.height} px · ${formatBytes(sourceFile.size)}`
                  : "2400 x 1600 px · Data contoh · Batas gambar maks 100 MB"}
              </span>
            </div>

            <div className="nb-field min-w-[220px]">
              <label htmlFor="upload-media-gambar" className="nb-label text-xs">
                Pilih Media Sumber (JPG/PNG/WebP)
              </label>
              <input
                id="upload-media-gambar"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="nb-input p-1.5 text-sm"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleSourceFileChange(file);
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
              if (dropped) void handleSourceFileChange(dropped);
            }}
          >
            <InteractiveWatermarkStage
              mediaDim={sourceDim}
              watermarkDim={watermarkDim}
              watermarkPreviewUrl={watermarkUrl}
              config={config}
              onConfigChange={setConfig}
            >
            {sourceUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sourceUrl}
                alt="Pratinjau Media Sumber yang akan diberi watermark"
                draggable={false}
                style={{
                  display: "block",
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                }}
              />
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 640 400"
                width="640"
                height="400"
                role="img"
                aria-label="Kanvas pratinjau gambar contoh"
                style={{ display: "block", width: "100%", height: "100%" }}
              >
                <rect x="0" y="0" width="640" height="400" fill="#EBF3FF" />
                <rect
                  x="44"
                  y="42"
                  width="248"
                  height="316"
                  fill="#FFFFFF"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <rect
                  x="66"
                  y="64"
                  width="204"
                  height="170"
                  fill="#6FA8FF"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <circle
                  cx="168"
                  cy="149"
                  r="46"
                  fill="#FF7AB6"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <line
                  x1="66"
                  y1="260"
                  x2="246"
                  y2="260"
                  stroke="#161616"
                  strokeWidth="5"
                />
                <line
                  x1="66"
                  y1="284"
                  x2="210"
                  y2="284"
                  stroke="#4F4B43"
                  strokeWidth="4"
                />
                <rect
                  x="316"
                  y="42"
                  width="280"
                  height="206"
                  fill="#FFFFFF"
                  stroke="#161616"
                  strokeWidth="3"
                />
                <rect
                  x="338"
                  y="64"
                  width="236"
                  height="110"
                  fill="#5EE0A0"
                  stroke="#161616"
                  strokeWidth="2.5"
                />
                <path
                  d="M358 156 L416 98 L468 142 L512 114 L556 156 Z"
                  fill="#FFFFFF"
                  stroke="#161616"
                  strokeWidth="2.5"
                />
                <rect
                  x="316"
                  y="266"
                  width="280"
                  height="92"
                  fill="#FFFFFF"
                  stroke="#161616"
                  strokeWidth="3"
                />
              </svg>
            )}
            </InteractiveWatermarkStage>
          </div>

          <section className="cw-export-bar" aria-label="Pengaturan export gambar">
            <div className="flex flex-wrap items-center gap-4">
              <fieldset className="m-0 border-0 p-0">
                <legend className="nb-label mb-1.5">Format Output Gambar</legend>
                <div className="cw-choice-row">
                  {(["jpg", "png", "webp"] as const).map((fmt) => (
                    <label key={fmt} className="cw-choice-label nb-check">
                      <input
                        type="radio"
                        name="export-format"
                        value={fmt}
                        className="nb-radio"
                        checked={outputFormat === fmt}
                        onChange={() => setOutputFormat(fmt)}
                      />
                      <span>{fmt === "webp" ? "WebP" : fmt.toUpperCase()}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {outputFormat !== "png" ? (
                <div className="nb-field min-w-[160px]">
                  <label htmlFor="kualitas-export" className="nb-label">
                    Kualitas (<span className="cw-tabular">{jpgQuality}%</span>)
                  </label>
                  <input
                    id="kualitas-export"
                    type="range"
                    min={40}
                    max={100}
                    value={jpgQuality}
                    className="nb-input cw-range-input"
                    onChange={(e) => setJpgQuality(Number(e.target.value))}
                  />
                </div>
              ) : null}
            </div>

            <div className="nb-row">
              <NbButton
                type="button"
                variant="primary"
                disabled={status === "loading"}
                onClick={handleExport}
              >
                {status === "loading" ? "Merender..." : "Export & Download"}
              </NbButton>
              <NbButton
                type="button"
                variant="blue"
                disabled={savingResult || status === "loading"}
                onClick={() => void handleOpenSaveResult()}
              >
                {savingResult ? "Menyimpan..." : "Simpan ke Akun"}
              </NbButton>
            </div>
          </section>

          {status !== "idle" ? (
            <div
              className="cw-state-box mt-4"
              data-state={status}
              role={status === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              <strong>
                {status === "loading"
                  ? "Merender Canvas Resolusi Penuh"
                  : status === "error"
                    ? "Gagal Memproses Gambar"
                    : "Hasil Watermark Siap"}
              </strong>
              <span>{statusMessage}</span>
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
          isGuest={isGuest}
        />
      </div>

      <GuestUpgradeModal
        open={guestModalReason !== null}
        reason={guestModalReason ?? "result"}
        nextPath="/editor"
        onClose={() => setGuestModalReason(null)}
      />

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
          <NbField id="f-preset-nama" label="Nama Preset Baru">
            <NbInput
              id="f-preset-nama"
              type="text"
              placeholder="Misal: Logo Katalog Toko"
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

