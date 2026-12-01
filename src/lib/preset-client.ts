import { validateWatermarkImageFile } from "@/core/domain/watermark-config";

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

async function readImageDimensions(
  blob: Blob,
): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(blob);
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close();
    return dims;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Dimensi logo tidak dapat dibaca."));
    };
    img.src = url;
  });
}

export async function fetchUserPresetsClient(): Promise<{
  items: ClientPresetItem[];
  usage: ClientQuotaUsage;
}> {
  const res = await fetch("/api/watermarks", { cache: "no-store" });
  const body = (await res.json().catch(() => null)) as {
    items?: ClientPresetItem[];
    usage?: ClientQuotaUsage;
    error?: { message?: string };
  } | null;

  if (!res.ok || !body?.items || !body.usage) {
    throw new Error(
      body?.error?.message ?? "Gagal memuat daftar preset watermark.",
    );
  }
  return { items: body.items, usage: body.usage };
}

/**
 * Executes the signed 3-step upload flow (`presign` -> R2/B2 PUT -> `confirm`).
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

  const dims = await readImageDimensions(params.file);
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
    throw new Error(
      confirmData?.error?.message ?? "Gagal mengonfirmasi penyimpanan preset.",
    );
  }
  return confirmData.item;
}
