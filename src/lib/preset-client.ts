import { validateWatermarkImageFile } from "@/core/domain/watermark-config";
import { readImageBlobDimensions } from "@/lib/media-dimensions";

export interface ClientPresetItem {
  id: string;
  name: string;
  mime_type: string;
  file_size_bytes: number;
  width: number;
  height: number;
  is_default: boolean;
  preview_url: string;
  created_at: string;
}

export interface ClientQuotaUsage {
  used_bytes: number;
  storage_quota_bytes: number;
  preset_count: number;
  max_presets: number;
}

export type PresetStorageMode = "object_storage" | "database";

let cachedStorageMode: PresetStorageMode | null = null;

/**
 * Resets cached storage mode hint (primarily useful in isolated client unit tests).
 */
export function resetPresetStorageModeCache(): void {
  cachedStorageMode = null;
}

export async function fetchUserPresetsClient(): Promise<{
  items: ClientPresetItem[];
  usage: ClientQuotaUsage;
}> {
  const res = await fetch("/api/watermarks", { cache: "no-store" });
  const body = (await res.json().catch(() => null)) as {
    items?: ClientPresetItem[];
    usage?: ClientQuotaUsage;
    storage_mode?: PresetStorageMode;
    error?: { message?: string };
  } | null;

  if (!res.ok || !body?.items || !body.usage) {
    throw new Error(
      body?.error?.message ?? "Gagal memuat daftar preset watermark.",
    );
  }

  if (
    body.storage_mode === "database" ||
    body.storage_mode === "object_storage"
  ) {
    cachedStorageMode = body.storage_mode;
  }

  return { items: body.items, usage: body.usage };
}

async function uploadPresetDirectToDatabase(params: {
  file: Blob;
  name: string;
  width: number;
  height: number;
  setAsDefault: boolean;
}): Promise<ClientPresetItem> {
  const formData = new FormData();
  formData.set("file", params.file, "preset.png");
  formData.set("name", params.name.trim());
  formData.set("width", String(params.width));
  formData.set("height", String(params.height));
  formData.set("set_as_default", params.setAsDefault ? "true" : "false");

  const res = await fetch("/api/watermarks", {
    method: "POST",
    body: formData,
  });
  const data = (await res.json().catch(() => null)) as {
    item?: ClientPresetItem;
    error?: { message?: string };
  } | null;

  if (!res.ok || !data?.item) {
    throw new Error(
      data?.error?.message ?? "Gagal menyimpan preset ke database akun.",
    );
  }
  return data.item;
}

/**
 * Uploads a watermark preset via signed S3/R2 flow (`presign` -> PUT -> `confirm`),
 * or directly into Neon PostgreSQL via `POST /api/watermarks` when object storage is not configured.
 */
export async function uploadWatermarkPresetClient(params: {
  file: Blob & { name?: string };
  name: string;
  setAsDefault?: boolean;
}): Promise<ClientPresetItem> {
  const check = validateWatermarkImageFile(params.file);
  if (!check.valid) {
    throw new Error(check.error ?? "File watermark tidak valid.");
  }

  const dims = await readImageBlobDimensions(params.file);

  if (cachedStorageMode === "database") {
    return uploadPresetDirectToDatabase({
      file: params.file,
      name: params.name,
      width: dims.width,
      height: dims.height,
      setAsDefault: Boolean(params.setAsDefault),
    });
  }

  const presignRes = await fetch("/api/watermarks/presign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: params.name.trim(),
      mime_type: params.file.type,
      file_size_bytes: params.file.size,
      width: dims.width,
      height: dims.height,
    }),
  });

  if (presignRes.status === 503) {
    cachedStorageMode = "database";
    return uploadPresetDirectToDatabase({
      file: params.file,
      name: params.name,
      width: dims.width,
      height: dims.height,
      setAsDefault: Boolean(params.setAsDefault),
    });
  }

  const presignData = (await presignRes.json().catch(() => null)) as {
    storage_key?: string;
    upload_url?: string;
    error?: { message?: string };
  } | null;

  if (!presignRes.ok || !presignData?.storage_key || !presignData.upload_url) {
    throw new Error(
      presignData?.error?.message ?? "Gagal menyiapkan unggahan preset.",
    );
  }

  const putRes = await fetch(presignData.upload_url, {
    method: "PUT",
    headers: { "content-type": params.file.type },
    body: params.file,
  });
  if (!putRes.ok) {
    throw new Error("Gagal mengunggah file logo ke storage privat.");
  }

  const confirmRes = await fetch("/api/watermarks/confirm", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      storage_key: presignData.storage_key,
      name: params.name.trim(),
      mime_type: params.file.type,
      file_size_bytes: params.file.size,
      width: dims.width,
      height: dims.height,
      set_as_default: Boolean(params.setAsDefault),
    }),
  });

  const confirmData = (await confirmRes.json().catch(() => null)) as {
    item?: ClientPresetItem;
    error?: { message?: string };
  } | null;
  if (!confirmRes.ok || !confirmData?.item) {
    throw new Error(confirmData?.error?.message ?? "Gagal menyimpan preset.");
  }

  return confirmData.item;
}
