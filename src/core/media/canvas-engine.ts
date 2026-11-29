import type { ImageExportFormat, WatermarkConfig } from "@/core/domain";
import {
  computePlacements,
  type Dimensions,
  type WatermarkPlacement,
} from "@/core/watermark";
import {
  MAX_IMAGE_SOURCE_BYTES,
  MAX_WATERMARK_PRESET_BYTES,
} from "@/shared/constants";

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

export type FileValidationResult =
  | { ok: true; mimeType: AllowedImageMime }
  | { ok: false; message: string };

export interface DecodedImage {
  width: number;
  height: number;
  source: CanvasImageSource;
  release: () => void;
}

export interface CanvasRuntimeAdapter {
  decodeImage(blob: Blob): Promise<DecodedImage>;
  createCanvas(): HTMLCanvasElement;
}

const ALLOWED_IMAGE_MIMES = new Set<AllowedImageMime>([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function inferMimeFromName(name?: string): AllowedImageMime | null {
  if (!name) return null;
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return null;
}

export function validateSourceImageFile(file: {
  type: string;
  size: number;
  name?: string;
}): FileValidationResult {
  const mime =
    (ALLOWED_IMAGE_MIMES.has(file.type as AllowedImageMime)
      ? (file.type as AllowedImageMime)
      : inferMimeFromName(file.name)) ?? null;

  if (!mime) {
    return {
      ok: false,
      message: "Format Media Sumber tidak didukung. Gunakan file JPG, PNG, atau WebP.",
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      message: "File gambar kosong atau tidak dapat dibaca.",
    };
  }

  if (file.size > MAX_IMAGE_SOURCE_BYTES) {
    return {
      ok: false,
      message: "Ukuran gambar melebihi batas maksimal 100 MB untuk editor browser.",
    };
  }

  return { ok: true, mimeType: mime };
}

export function validateWatermarkFile(file: {
  type: string;
  size: number;
  name?: string;
}): FileValidationResult {
  const mime =
    (ALLOWED_IMAGE_MIMES.has(file.type as AllowedImageMime)
      ? (file.type as AllowedImageMime)
      : inferMimeFromName(file.name)) ?? null;

  if (!mime) {
    return {
      ok: false,
      message:
        "Format Watermark Custom tidak didukung. Gunakan file PNG transparan, JPG, atau WebP.",
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      message: "File Watermark Custom kosong atau rusak.",
    };
  }

  if (file.size > MAX_WATERMARK_PRESET_BYTES) {
    return {
      ok: false,
      message: "Ukuran file Watermark Custom maksimal 10 MB.",
    };
  }

  return { ok: true, mimeType: mime };
}

export function computeThumbnailDimensions(
  width: number,
  height: number,
  maxLongestSide = 400
): Dimensions {
  if (width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxLongestSide) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxLongestSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function decodeImageBrowser(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob);
    return {
      width: bitmap.width,
      height: bitmap.height,
      source: bitmap,
      release: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error("Gagal memuat file gambar di memori browser."));
      el.src = objectUrl;
    });

    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      source: img,
      release: () => {
        img.src = "";
        URL.revokeObjectURL(objectUrl);
      },
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

const DEFAULT_BROWSER_ADAPTER: CanvasRuntimeAdapter = {
  decodeImage: decodeImageBrowser,
  createCanvas: () => {
    if (typeof document === "undefined") {
      throw new Error("Canvas API hanya tersedia di lingkungan browser.");
    }
    return document.createElement("canvas");
  },
};

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Gagal mengekspor hasil gambar dari Canvas."));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function drawPlacementsOnContext(
  ctx: CanvasRenderingContext2D,
  watermarkSource: CanvasImageSource,
  placements: WatermarkPlacement[]
): void {
  for (const placement of placements) {
    ctx.save();
    ctx.globalAlpha = placement.opacity;
    ctx.translate(placement.centerX, placement.centerY);
    if (placement.rotationDeg !== 0) {
      ctx.rotate((placement.rotationDeg * Math.PI) / 180);
    }
    ctx.drawImage(
      watermarkSource,
      -placement.width / 2,
      -placement.height / 2,
      placement.width,
      placement.height
    );
    ctx.restore();
  }
}

export function formatToMime(format: ImageExportFormat): AllowedImageMime {
  switch (format) {
    case "jpg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "png":
    default:
      return "image/png";
  }
}

export async function readImageDimensions(
  blob: Blob,
  adapter: CanvasRuntimeAdapter = DEFAULT_BROWSER_ADAPTER
): Promise<Dimensions> {
  const decoded = await adapter.decodeImage(blob);
  try {
    return { width: decoded.width, height: decoded.height };
  } finally {
    decoded.release();
  }
}

export interface RenderImageParams {
  sourceFile: Blob;
  watermarkFile: Blob;
  config: WatermarkConfig;
  outputFormat: ImageExportFormat;
  quality?: number; // 0.1 - 1.0 for jpg/webp
}

export interface RenderImageOutput {
  blob: Blob;
  mimeType: AllowedImageMime;
  width: number;
  height: number;
}

export async function renderWatermarkedImage(
  params: RenderImageParams,
  adapter: CanvasRuntimeAdapter = DEFAULT_BROWSER_ADAPTER
): Promise<RenderImageOutput> {
  const sourceDecoded = await adapter.decodeImage(params.sourceFile);
  let watermarkDecoded: DecodedImage | null = null;
  const canvas = adapter.createCanvas();

  try {
    watermarkDecoded = await adapter.decodeImage(params.watermarkFile);

    canvas.width = sourceDecoded.width;
    canvas.height = sourceDecoded.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks Canvas 2D tidak tersedia pada browser ini.");
    }

    const mimeType = formatToMime(params.outputFormat);
    if (mimeType === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.drawImage(
      sourceDecoded.source,
      0,
      0,
      sourceDecoded.width,
      sourceDecoded.height
    );

    const placements = computePlacements(
      { width: sourceDecoded.width, height: sourceDecoded.height },
      { width: watermarkDecoded.width, height: watermarkDecoded.height },
      params.config
    );

    drawPlacementsOnContext(ctx, watermarkDecoded.source, placements);

    const exportQuality =
      mimeType === "image/png"
        ? undefined
        : Math.min(1, Math.max(0.1, params.quality ?? 0.92));

    const blob = await canvasToBlob(canvas, mimeType, exportQuality);
    return {
      blob,
      mimeType,
      width: sourceDecoded.width,
      height: sourceDecoded.height,
    };
  } finally {
    sourceDecoded.release();
    watermarkDecoded?.release();
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Generates a full-frame transparent PNG overlay for FFmpeg.wasm video compositing,
 * using the exact same WatermarkLayoutEngine placements as the image editor.
 */
export async function renderWatermarkOverlayPng(
  videoDim: Dimensions,
  watermarkFile: Blob,
  config: WatermarkConfig,
  adapter: CanvasRuntimeAdapter = DEFAULT_BROWSER_ADAPTER
): Promise<Blob> {
  const watermarkDecoded = await adapter.decodeImage(watermarkFile);
  const canvas = adapter.createCanvas();

  try {
    canvas.width = Math.max(2, Math.round(videoDim.width));
    canvas.height = Math.max(2, Math.round(videoDim.height));

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks Canvas 2D tidak tersedia untuk overlay video.");
    }

    const placements = computePlacements(
      { width: canvas.width, height: canvas.height },
      { width: watermarkDecoded.width, height: watermarkDecoded.height },
      config
    );

    drawPlacementsOnContext(ctx, watermarkDecoded.source, placements);

    return await canvasToBlob(canvas, "image/png");
  } finally {
    watermarkDecoded.release();
    canvas.width = 0;
    canvas.height = 0;
  }
}

function isVideoElement(
  source: Blob | HTMLVideoElement
): source is HTMLVideoElement {
  return (
    typeof HTMLVideoElement !== "undefined" && source instanceof HTMLVideoElement
  );
}

/**
 * Generates a lightweight WebP thumbnail (<= 400px longest side) for account history.
 */
export async function generateThumbnailWebP(
  source: Blob | HTMLVideoElement,
  maxLongestSide = 400,
  adapter: CanvasRuntimeAdapter = DEFAULT_BROWSER_ADAPTER
): Promise<{ blob: Blob; width: number; height: number }> {
  const canvas = adapter.createCanvas();
  let decoded: DecodedImage | null = null;

  try {
    let rawWidth = 0;
    let rawHeight = 0;
    let drawSource: CanvasImageSource;

    if (isVideoElement(source)) {
      rawWidth = source.videoWidth || 640;
      rawHeight = source.videoHeight || 360;
      drawSource = source;
    } else {
      decoded = await adapter.decodeImage(source);
      rawWidth = decoded.width;
      rawHeight = decoded.height;
      drawSource = decoded.source;
    }

    const target = computeThumbnailDimensions(
      rawWidth,
      rawHeight,
      maxLongestSide
    );
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks Canvas 2D tidak tersedia untuk thumbnail.");
    }

    ctx.drawImage(drawSource, 0, 0, target.width, target.height);
    const blob = await canvasToBlob(canvas, "image/webp", 0.78);
    return {
      blob,
      width: target.width,
      height: target.height,
    };
  } finally {
    decoded?.release();
    canvas.width = 0;
    canvas.height = 0;
  }
}

