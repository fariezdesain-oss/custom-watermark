"use client";

import {
  WatermarkConfigSchema,
  type QuotaUsage,
  type ResultHistoryItem,
  type ResultMediaType,
  type ResultMimeType,
  type ResultOutputFormat,
  type WatermarkConfig,
} from "@/core/domain";
import { generateThumbnailWebP } from "@/core/media/canvas-engine";
import { MAX_SAVED_RESULT_BYTES } from "@/shared/constants";
import { readApiErrorMessage } from "./auth-client";

const REUSE_CONFIG_STORAGE_KEY = "cw-reuse-config";

const FORMAT_TO_MIME: Record<ResultOutputFormat, ResultMimeType> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
};

export interface SaveResultToAccountParams {
  mediaType: ResultMediaType;
  originalFilename: string;
  outputFormat: ResultOutputFormat;
  resultBlob: Blob;
  thumbnailSource?: Blob | HTMLVideoElement | null;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  watermarkId?: string | null;
  configSnapshot: WatermarkConfig;
}

export interface SaveResultOutcome {
  item: ResultHistoryItem;
  usage: QuotaUsage;
}

/**
 * Generates optional 400px WebP thumbnail, requests presigned URLs, uploads direct
 * to private object storage, and confirms DB retention (30 days).
 */
export async function saveWatermarkedResultToAccount(
  params: SaveResultToAccountParams,
): Promise<SaveResultOutcome> {
  if (params.resultBlob.size > MAX_SAVED_RESULT_BYTES) {
    throw new Error(
      "Ukuran hasil melebihi batas maksimal simpan 100 MB. File tetap dapat diunduh secara lokal ke perangkat Anda.",
    );
  }

  let thumbnailBlob: Blob | null = null;
  if (params.thumbnailSource) {
    try {
      const thumb = await generateThumbnailWebP(params.thumbnailSource, 400);
      thumbnailBlob = thumb.blob;
    } catch {
      thumbnailBlob = null;
    }
  }

  const mimeType = FORMAT_TO_MIME[params.outputFormat];
  const presignRes = await fetch("/api/results/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: params.mediaType,
      original_filename: params.originalFilename,
      output_format: params.outputFormat,
      mime_type: mimeType,
      file_size_bytes: params.resultBlob.size,
      thumbnail_size_bytes: thumbnailBlob ? thumbnailBlob.size : 0,
      width: params.width ?? null,
      height: params.height ?? null,
      duration_seconds: params.durationSeconds ?? null,
      watermark_id: params.watermarkId ?? null,
      config_snapshot: params.configSnapshot,
    }),
  });

  if (!presignRes.ok) {
    const fallback =
      presignRes.status === 409
        ? "Kuota penyimpanan akun 250 MB penuh. Hapus hasil lama di /history."
        : "Gagal menyiapkan penyimpanan hasil ke akun.";
    const msg = await readApiErrorMessage(presignRes, fallback);
    throw new Error(msg);
  }

  const presignData = (await presignRes.json()) as {
    result_id: string;
    upload_url: string;
    thumbnail_upload_url: string | null;
  };

  const putMainRes = await fetch(presignData.upload_url, {
    method: "PUT",
    headers: { "Content-Type": mimeType },
    body: params.resultBlob,
  });
  if (!putMainRes.ok) {
    throw new Error(
      "Berkas hasil gagal dikirim ke storage privat. File unduhan lokal Anda tetap aman.",
    );
  }

  if (thumbnailBlob && presignData.thumbnail_upload_url) {
    await fetch(presignData.thumbnail_upload_url, {
      method: "PUT",
      headers: { "Content-Type": "image/webp" },
      body: thumbnailBlob,
    }).catch(() => undefined);
  }

  const confirmRes = await fetch("/api/results/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ result_id: presignData.result_id }),
  });

  if (!confirmRes.ok) {
    const msg = await readApiErrorMessage(
      confirmRes,
      "Gagal mengonfirmasi penyimpanan hasil watermark.",
    );
    throw new Error(msg);
  }

  return (await confirmRes.json()) as SaveResultOutcome;
}

/**
 * Reads and clears a reused WatermarkConfig snapshot saved by `/history`.
 */
export function consumeReuseConfigFromSession(
  fallback: WatermarkConfig,
): WatermarkConfig {
  if (typeof window === "undefined") return fallback;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reuse") !== "1") {
      return fallback;
    }
    const raw = window.sessionStorage.getItem(REUSE_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    window.sessionStorage.removeItem(REUSE_CONFIG_STORAGE_KEY);
    const parsed = WatermarkConfigSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

