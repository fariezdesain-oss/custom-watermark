"use client";

import type { QuotaUsage, WatermarkPresetItem } from "@/core/domain";
import { readImageDimensions } from "@/core/media/canvas-engine";
import type { Dimensions } from "@/core/watermark";
import { readApiErrorMessage } from "./auth-client";

export interface PresetSummary {
  id: string;
  name: string;
  is_default: boolean;
  preview_url?: string;
}

export async function fetchAccountPresets(): Promise<{
  items: WatermarkPresetItem[];
  usage: QuotaUsage;
}> {
  const response = await fetch("/api/watermarks", { cache: "no-store" });
  if (!response.ok) {
    const msg = await readApiErrorMessage(
      response,
      "Gagal memuat daftar Preset Watermark akun.",
    );
    throw new Error(msg);
  }
  return (await response.json()) as {
    items: WatermarkPresetItem[];
    usage: QuotaUsage;
  };
}

function resolveWatermarkMime(blob: Blob): "image/png" | "image/jpeg" | "image/webp" {
  if (blob.type === "image/png") return "image/png";
  if (blob.type === "image/jpeg") return "image/jpeg";
  if (blob.type === "image/webp") return "image/webp";
  return "image/png";
}

export async function uploadWatermarkPreset(params: {
  file: Blob;
  name: string;
  width: number;
  height: number;
  setAsDefault: boolean;
}): Promise<WatermarkPresetItem> {
  const mimeType = resolveWatermarkMime(params.file);
  const presignRes = await fetch("/api/watermarks/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: params.name.trim(),
      mime_type: mimeType,
      file_size_bytes: params.file.size,
      width: params.width,
      height: params.height,
    }),
  });

  if (!presignRes.ok) {
    const msg = await readApiErrorMessage(
      presignRes,
      "Gagal menyiapkan URL unggahan preset.",
    );
    throw new Error(msg);
  }

  const presignData = (await presignRes.json()) as {
    storage_key: string;
    upload_url: string;
  };

  const putRes = await fetch(presignData.upload_url, {
    method: "PUT",
    headers: { "Content-Type": mimeType },
    body: params.file,
  });

  if (!putRes.ok) {
    throw new Error(
      "File watermark gagal dikirim ke penyimpanan privat. Coba lagi.",
    );
  }

  const confirmRes = await fetch("/api/watermarks/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      storage_key: presignData.storage_key,
      name: params.name.trim(),
      mime_type: mimeType,
      file_size_bytes: params.file.size,
      width: params.width,
      height: params.height,
      set_as_default: params.setAsDefault,
    }),
  });

  if (!confirmRes.ok) {
    const msg = await readApiErrorMessage(
      confirmRes,
      "Gagal menyimpan metadata preset watermark.",
    );
    throw new Error(msg);
  }

  const data = (await confirmRes.json()) as { item: WatermarkPresetItem };
  return data.item;
}

export async function markPresetAsDefault(
  presetId: string,
): Promise<WatermarkPresetItem> {
  const response = await fetch(`/api/watermarks/${presetId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_default: true }),
  });
  if (!response.ok) {
    const msg = await readApiErrorMessage(
      response,
      "Gagal menjadikan preset sebagai Preset Default.",
    );
    throw new Error(msg);
  }
  const data = (await response.json()) as { item: WatermarkPresetItem };
  return data.item;
}

export async function loadPresetImageAsset(
  preset: Pick<PresetSummary, "preview_url">,
): Promise<{ blob: Blob; dims: Dimensions }> {
  if (!preset.preview_url) {
    throw new Error("URL pratinjau preset tidak tersedia.");
  }
  const response = await fetch(preset.preview_url);
  if (!response.ok) {
    throw new Error("Gagal mengunduh gambar preset dari signed URL.");
  }
  const blob = await response.blob();
  const dims = await readImageDimensions(blob);
  return { blob, dims };
}

