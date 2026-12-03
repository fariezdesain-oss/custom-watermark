import {
  watermarkConfigSchema,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import { renderWatermarkOverlayPng } from "@/core/media/canvas-engine";
import type { ClientQuotaUsage } from "@/lib/preset-client";

export interface ClientResultItem {
  id: string;
  watermark_id: string | null;
  media_type: "image" | "video";
  original_filename: string;
  output_format: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  config_snapshot: unknown;
  thumbnail_url: string;
  created_at: string;
  expires_at: string;
  days_remaining: number;
}

export interface ListResultsResponse {
  items: ClientResultItem[];
  total: number;
  usage: ClientQuotaUsage;
}

export interface SaveResultInput {
  mediaType: "image" | "video";
  originalFilename: string;
  outputFormat: "jpg" | "png" | "webp" | "mp4";
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "video/mp4";
  resultBlob: Blob;
  thumbnailBlob?: Blob | null;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  watermarkId?: string | null;
  configSnapshot: WatermarkConfig;
}

async function parseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { message?: string };
    };
    return body.error?.message ?? fallback;
  } catch {
    return fallback;
  }
}

export function encodeWatermarkConfigParam(config: unknown): string | null {
  const parsed = watermarkConfigSchema.safeParse(config);
  if (!parsed.success) return null;
  return encodeURIComponent(JSON.stringify(parsed.data));
}

export function parseWatermarkConfigParam(
  raw?: string | null,
): WatermarkConfig | undefined {
  if (!raw) return undefined;
  try {
    const decoded = raw.toLowerCase().startsWith("%7b")
      ? decodeURIComponent(raw)
      : raw;
    const json = JSON.parse(decoded) as unknown;
    const parsed = watermarkConfigSchema.safeParse(json);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export async function fetchUserResultsClient(params?: {
  mediaType?: "image" | "video";
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<ListResultsResponse> {
  const query = new URLSearchParams();
  if (params?.mediaType) query.set("media_type", params.mediaType);
  if (params?.q && params.q.trim()) query.set("q", params.q.trim());
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.offset) query.set("offset", String(params.offset));

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const response = await fetch(`/api/results${suffix}`, {
    method: "GET",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Gagal memuat daftar riwayat hasil."),
    );
  }
  return (await response.json()) as ListResultsResponse;
}

export async function saveResultToAccountClient(
  input: SaveResultInput,
): Promise<{ item: ClientResultItem; usage: ClientQuotaUsage }> {
  const thumbSize = input.thumbnailBlob?.size ?? 0;
  const thumbMime: "image/webp" | "image/png" =
    input.thumbnailBlob?.type === "image/png" ? "image/png" : "image/webp";

  const presignRes = await fetch("/api/results/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: input.mediaType,
      original_filename: input.originalFilename,
      output_format: input.outputFormat,
      mime_type: input.mimeType,
      file_size_bytes: input.resultBlob.size,
      thumbnail_size_bytes: thumbSize,
      thumbnail_mime_type: thumbMime,
      width: input.width ?? null,
      height: input.height ?? null,
      duration_seconds: input.durationSeconds ?? null,
      watermark_id: input.watermarkId ?? null,
      config_snapshot: input.configSnapshot,
    }),
  });

  if (!presignRes.ok) {
    throw new Error(
      await parseErrorMessage(
        presignRes,
        "Gagal menyiapkan unggahan hasil ke akun.",
      ),
    );
  }

  const presignData = (await presignRes.json()) as {
    result_id?: string;
    upload_url?: string;
    thumbnail_upload_url?: string;
  };
  if (!presignData.result_id || !presignData.upload_url) {
    throw new Error("Respons presign upload dari server tidak lengkap.");
  }

  try {
    const putMain = await fetch(presignData.upload_url, {
      method: "PUT",
      headers: { "Content-Type": input.mimeType },
      body: input.resultBlob,
    });

    if (!putMain.ok) {
      throw new Error(
        "Gagal mengunggah file hasil ke storage privat R2/B2. Unduh lokal tetap tersedia.",
      );
    }

    if (
      input.thumbnailBlob &&
      input.thumbnailBlob.size > 0 &&
      presignData.thumbnail_upload_url
    ) {
      const putThumb = await fetch(presignData.thumbnail_upload_url, {
        method: "PUT",
        headers: { "Content-Type": thumbMime },
        body: input.thumbnailBlob,
      });
      if (!putThumb.ok) {
        throw new Error("Gagal mengunggah thumbnail pratinjau ke storage privat.");
      }
    }

    const confirmRes = await fetch("/api/results/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ result_id: presignData.result_id }),
    });

    if (!confirmRes.ok) {
      throw new Error(
        await parseErrorMessage(
          confirmRes,
          "Gagal mengonfirmasi penyimpanan hasil ke riwayat.",
        ),
      );
    }

    return (await confirmRes.json()) as {
      item: ClientResultItem;
      usage: ClientQuotaUsage;
    };
  } catch (error) {
    await fetch(`/api/results/${encodeURIComponent(presignData.result_id)}`, {
      method: "DELETE",
    }).catch(() => undefined);
    throw error;
  }
}

export async function getResultDownloadUrlClient(id: string): Promise<{
  download_url: string;
  filename: string;
  expires_in_seconds: number;
}> {
  const response = await fetch(`/api/results/${encodeURIComponent(id)}/download`, {
    method: "GET",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        "Gagal membuat tautan unduhan ulang untuk hasil ini.",
      ),
    );
  }
  return (await response.json()) as {
    download_url: string;
    filename: string;
    expires_in_seconds: number;
  };
}

export async function deleteResultClient(
  id: string,
): Promise<{ deleted_id: string; usage: ClientQuotaUsage }> {
  const response = await fetch(`/api/results/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Gagal menghapus riwayat hasil."),
    );
  }
  return (await response.json()) as {
    deleted_id: string;
    usage: ClientQuotaUsage;
  };
}

/**
 * Captures a WebP thumbnail capped at 400px from a `<video>` element.
 */
export async function captureVideoWebpThumbnail(
  videoEl: HTMLVideoElement | null,
  maxDimension: number = 400,
  watermarkOverlay?: {
    watermarkBlob: Blob;
    config: WatermarkConfig;
  },
): Promise<Blob | null> {
  if (
    !videoEl ||
    videoEl.readyState < 2 ||
    videoEl.videoWidth <= 0 ||
    videoEl.videoHeight <= 0
  ) {
    return null;
  }
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(
      1,
      maxDimension / Math.max(videoEl.videoWidth, videoEl.videoHeight),
    );
    const width = Math.max(1, Math.round(videoEl.videoWidth * scale));
    const height = Math.max(1, Math.round(videoEl.videoHeight * scale));
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, width, height);

    if (watermarkOverlay && typeof createImageBitmap === "function") {
      try {
        const overlayPng = await renderWatermarkOverlayPng(
          { width, height },
          watermarkOverlay.watermarkBlob,
          watermarkOverlay.config,
        );
        const overlayBitmap = await createImageBitmap(overlayPng);
        try {
          ctx.drawImage(overlayBitmap, 0, 0, width, height);
        } finally {
          overlayBitmap.close?.();
        }
      } catch {
        // Keep base video frame thumbnail if watermark overlay decoding fails in test env.
      }
    }

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/webp", 0.8);
    });
  } catch {
    return null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
