import type {
  ExportImageFormat,
  WatermarkConfig,
} from "@/core/domain/watermark-config";
import {
  renderWatermarkedImage,
  type RenderedImageOutput,
} from "./canvas-engine";
import { createZipArchiveFromBlobs } from "./zip-builder";

export type BatchDownloadMode = "individual" | "zip";

export interface BatchImageItem {
  id: string;
  file: File;
}

export interface BatchExportProgress {
  current: number;
  total: number;
  currentFilename: string;
}

export interface BatchExportItemSummary {
  id: string;
  sourceName: string;
  outputName: string;
  byteSize: number;
  width: number;
  height: number;
  format: ExportImageFormat;
}

export interface BatchExportFailure {
  id: string;
  sourceName: string;
  error: string;
}

export interface BatchExportSummary {
  items: BatchExportItemSummary[];
  failed: BatchExportFailure[];
  totalBytes: number;
  format: ExportImageFormat;
  mode: BatchDownloadMode;
  zipFilename?: string;
}

export interface ExportWatermarkedImageBatchOptions {
  items: readonly BatchImageItem[];
  watermarkBlob: Blob;
  config: WatermarkConfig;
  downloadMode: BatchDownloadMode;
  onProgress?: (progress: BatchExportProgress) => void;
  renderImage?: (
    sourceFile: Blob,
    watermarkFile: Blob,
    config: WatermarkConfig,
  ) => Promise<RenderedImageOutput>;
  triggerDownload?: (blob: Blob, filename: string) => void;
  delayMs?: number;
}

/**
 * Builds a collision-free output filename inside a single batch export.
 */
export function buildUniqueOutputFilename(
  originalName: string,
  format: ExportImageFormat,
  usedLowerNames: Set<string>,
): string {
  const stem = originalName.replace(/\.[^.]+$/, "").trim() || "watermark-studio";
  let candidate = `${stem}-watermarked.${format}`;
  let suffix = 2;
  while (usedLowerNames.has(candidate.toLowerCase())) {
    candidate = `${stem}-${suffix}-watermarked.${format}`;
    suffix += 1;
  }
  usedLowerNames.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Triggers a direct client-side file download and revokes the temporary object URL later.
 */
export function triggerBrowserDownload(
  blob: Blob,
  filename: string,
  revokeDelayMs = 10_000,
): void {
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = downloadUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), revokeDelayMs);
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Sequentially renders every queued image with the active watermark and delivers
 * either individual browser downloads or a single bundled ZIP archive.
 */
export async function exportWatermarkedImageBatch({
  items,
  watermarkBlob,
  config,
  downloadMode,
  onProgress,
  renderImage = renderWatermarkedImage,
  triggerDownload = triggerBrowserDownload,
  delayMs = 180,
}: ExportWatermarkedImageBatchOptions): Promise<BatchExportSummary> {
  if (items.length === 0) {
    throw new Error("Pilih minimal 1 gambar sumber sebelum mengekspor.");
  }

  const usedLowerNames = new Set<string>();
  const succeeded: BatchExportItemSummary[] = [];
  const failed: BatchExportFailure[] = [];
  const zipEntries: Array<{ name: string; blob: Blob }> = [];
  let totalBytes = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    onProgress?.({
      current: i + 1,
      total: items.length,
      currentFilename: item.file.name,
    });

    try {
      const rendered = await renderImage(item.file, watermarkBlob, config);
      const outputName = buildUniqueOutputFilename(
        item.file.name,
        rendered.format,
        usedLowerNames,
      );

      if (downloadMode === "individual") {
        triggerDownload(rendered.outputBlob, outputName);
        if (delayMs > 0 && i < items.length - 1) {
          await waitMs(delayMs);
        }
      } else {
        zipEntries.push({
          name: outputName,
          blob: rendered.outputBlob,
        });
      }

      totalBytes += rendered.outputBlob.size;
      succeeded.push({
        id: item.id,
        sourceName: item.file.name,
        outputName,
        byteSize: rendered.outputBlob.size,
        width: rendered.width,
        height: rendered.height,
        format: rendered.format,
      });
    } catch (error) {
      failed.push({
        id: item.id,
        sourceName: item.file.name,
        error:
          error instanceof Error
            ? error.message
            : "Gagal merender gambar pada browser.",
      });
    }
  }

  if (succeeded.length === 0) {
    throw new Error(
      failed[0]?.error ?? "Terjadi kegagalan saat merender gambar.",
    );
  }

  let zipFilename: string | undefined;
  if (downloadMode === "zip") {
    const zipBlob = await createZipArchiveFromBlobs(zipEntries);
    zipFilename = `watermark-studio-${succeeded.length}-gambar.zip`;
    triggerDownload(zipBlob, zipFilename);
  }

  return {
    items: succeeded,
    failed,
    totalBytes,
    format: config.imageFormat,
    mode: downloadMode,
    zipFilename,
  };
}
