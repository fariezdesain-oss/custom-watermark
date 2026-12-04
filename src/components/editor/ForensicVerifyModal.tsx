"use client";

import { AlertTriangle, FileSearch, ShieldAlert, ShieldCheck, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { CelModal } from "@/components/layout/CelModal";
import {
  validateSourceImageFile,
  type WatermarkProtectionLevel,
} from "@/core/domain/watermark-config";
import {
  defaultDecodeImage,
  type CanvasBitmapLike,
} from "@/core/media/canvas-engine";
import {
  extractForensicWatermark,
  type ExtractForensicResult,
} from "@/core/watermark/forensic-dct";

export interface ForensicVerifyModalProps {
  open: boolean;
  onClose: () => void;
}

export interface ForensicScanDeps {
  decodeImage?: (blob: Blob) => Promise<CanvasBitmapLike>;
  extractFromBitmap?: (
    bitmap: CanvasBitmapLike,
  ) => ExtractForensicResult;
}

function defaultExtractFromBitmap(
  bitmap: CanvasBitmapLike,
): ExtractForensicResult {
  const width = bitmap.width;
  const height = bitmap.height;
  if (width <= 0 || height <= 0) {
    throw new Error("Dimensi gambar tidak valid untuk dipindai.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks 2D browser tidak tersedia untuk pemindaian DCT.");
    }
    ctx.drawImage(bitmap as unknown as CanvasImageSource, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    return extractForensicWatermark(imgData.data, width, height);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function scanImageFileForForensic(
  file: File,
  deps: ForensicScanDeps = {},
): Promise<{
  filename: string;
  width: number;
  height: number;
  result: ExtractForensicResult;
}> {
  const check = validateSourceImageFile(file);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const decode = deps.decodeImage ?? defaultDecodeImage;
  const extract = deps.extractFromBitmap ?? defaultExtractFromBitmap;

  let bitmap: CanvasBitmapLike | null = null;
  try {
    bitmap = await decode(file);
    const result = extract(bitmap);
    return {
      filename: file.name,
      width: bitmap.width,
      height: bitmap.height,
      result,
    };
  } finally {
    bitmap?.close?.();
  }
}

function formatProtectionLabel(level: WatermarkProtectionLevel): string {
  if (level === "max") return "Proteksi Maksimal";
  if (level === "anti-ai") return "Anti-AI Seimbang";
  return "Standar";
}

function formatCreatedAt(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

/**
 * Client-side modal that reads an image file locally via HTML5 Canvas and verifies
 * whether it carries a Watermark Studio 8x8 DCT ownership fingerprint.
 */
export function ForensicVerifyModal({
  open,
  onClose,
}: ForensicVerifyModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scanEpochRef = useRef(0);
  const [scanning, setScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scanOutput, setScanOutput] = useState<{
    filename: string;
    width: number;
    height: number;
    result: ExtractForensicResult;
  } | null>(null);

  const handleClose = () => {
    scanEpochRef.current += 1;
    setScanning(false);
    onClose();
  };

  const handlePickFile = async (file: File | undefined) => {
    if (!file) return;
    const epoch = ++scanEpochRef.current;
    setScanning(true);
    setErrorMessage(null);
    setScanOutput(null);

    try {
      const outcome = await scanImageFileForForensic(file);
      if (epoch !== scanEpochRef.current) return;
      setScanOutput(outcome);
    } catch (err) {
      if (epoch !== scanEpochRef.current) return;
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal memindai sidik jari forensik dari gambar.",
      );
    } finally {
      if (epoch === scanEpochRef.current) {
        setScanning(false);
      }
    }
  };

  return (
    <CelModal
      open={open}
      onClose={handleClose}
      size="md"
      title="Verifikasi Sidik Jari Forensik"
      description="Periksa apakah gambar menyimpan sidik jari kepemilikan DCT dari Watermark Studio. Pemindaian 100% lokal di browser."
    >
      <div className="grid gap-4">
        <div className="rounded-xl border-2 border-dashed border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-4 text-center">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              void handlePickFile(file);
              e.target.value = "";
            }}
          />
          <FileSearch
            aria-hidden="true"
            className="mx-auto h-7 w-7 text-[var(--vk-color-accent)]"
          />
          <p className="mt-2 text-xs font-medium text-[var(--vk-color-muted)]">
            Pilih gambar JPG, PNG, atau WebP (min. 64 x 64 px) untuk mengecek
            muatan DCT tersembunyi walaupun watermark visual sudah dicoba dihapus.
          </p>
          <button
            type="button"
            disabled={scanning}
            onClick={() => inputRef.current?.click()}
            className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-4 text-xs font-extrabold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] disabled:opacity-60"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {scanning
              ? "Memindai blok DCT 8x8 secara lokal..."
              : "Pilih Gambar untuk Dipindai"}
          </button>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-surface-alt)] p-3 text-xs font-bold text-[var(--vk-color-danger)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {scanOutput ? (
          scanOutput.result.detected ? (
            <div
              data-forensic-result="detected"
              className="grid gap-2.5 rounded-xl border-2 border-[var(--vk-color-success)] bg-[var(--vk-color-surface)] p-4"
            >
              <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--vk-color-success)]">
                <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Sidik Jari Kepemilikan Terverifikasi</span>
              </div>
              <p className="cel-mono text-[11px] text-[var(--vk-color-muted)]">
                {scanOutput.filename} ({scanOutput.width} x {scanOutput.height} px)
              </p>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-[var(--vk-color-border)]/25 bg-[var(--vk-color-surface-alt)] p-2">
                  <dt className="text-[11px] font-bold text-[var(--vk-color-muted)]">
                    ID Pemilik
                  </dt>
                  <dd className="cel-mono mt-0.5 font-extrabold text-[var(--vk-color-text)]">
                    {scanOutput.result.ownerTag}
                  </dd>
                </div>
                <div className="rounded-lg border border-[var(--vk-color-border)]/25 bg-[var(--vk-color-surface-alt)] p-2">
                  <dt className="text-[11px] font-bold text-[var(--vk-color-muted)]">
                    Level Proteksi
                  </dt>
                  <dd className="mt-0.5 font-extrabold text-[var(--vk-color-text)]">
                    {formatProtectionLabel(scanOutput.result.protectionLevel)}
                    {scanOutput.result.resizeResistant
                      ? " · Tahan Resize (Kanonik)"
                      : ""}
                  </dd>
                </div>
                <div className="rounded-lg border border-[var(--vk-color-border)]/25 bg-[var(--vk-color-surface-alt)] p-2">
                  <dt className="text-[11px] font-bold text-[var(--vk-color-muted)]">
                    Waktu Pembuatan
                  </dt>
                  <dd className="mt-0.5 font-bold text-[var(--vk-color-text)]">
                    {formatCreatedAt(scanOutput.result.createdAtIso)}
                  </dd>
                </div>
                <div className="rounded-lg border border-[var(--vk-color-border)]/25 bg-[var(--vk-color-surface-alt)] p-2">
                  <dt className="text-[11px] font-bold text-[var(--vk-color-muted)]">
                    Keyakinan &amp; Blok
                  </dt>
                  <dd className="cel-mono mt-0.5 font-extrabold text-[var(--vk-color-text)]">
                    {scanOutput.result.confidencePercent}% ({scanOutput.result.blocksAnalyzed} blok)
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <div
              data-forensic-result="not-detected"
              className="grid gap-1.5 rounded-xl border-2 border-[var(--vk-color-warning)] bg-[var(--vk-color-surface)] p-4"
            >
              <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--vk-color-warning)]">
                <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Sidik Jari Forensik Tidak Ditemukan</span>
              </div>
              <p className="cel-mono text-[11px] text-[var(--vk-color-muted)]">
                {scanOutput.filename} ({scanOutput.width} x {scanOutput.height} px, {scanOutput.result.blocksAnalyzed} blok dianalisis)
              </p>
              <p className="text-xs leading-relaxed text-[var(--vk-color-muted)]">
                Gambar ini tidak memuat sinyal DCT Watermark Studio yang valid
                (fitur forensik belum aktif saat ekspor, resolusi di bawah 64 x 64 px,
                atau gambar mengalami kompresi/perubahan skala ekstrem).
              </p>
            </div>
          )
        ) : null}
      </div>
    </CelModal>
  );
}
