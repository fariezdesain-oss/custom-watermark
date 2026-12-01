import {
  formatToMimeType,
  validateSourceImageFile,
  validateWatermarkImageFile,
  type ExportImageFormat,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import {
  computePlacements,
  type Dimensions,
  type WatermarkPlacement,
} from "@/core/watermark/layout-engine";

export interface CanvasBitmapLike {
  readonly width: number;
  readonly height: number;
  close?: () => void;
}

export interface Canvas2DContextLike {
  clearRect: (x: number, y: number, w: number, h: number) => void;
  save: () => void;
  restore: () => void;
  translate: (x: number, y: number) => void;
  rotate: (angleRad: number) => void;
  drawImage: (
    image: CanvasBitmapLike | CanvasSurfaceLike,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ) => void;
  globalAlpha: number;
}

export interface CanvasSurfaceLike {
  width: number;
  height: number;
  getContext: (type: "2d") => Canvas2DContextLike | null;
  toBlob?: (
    callback: (blob: Blob | null) => void,
    type?: string,
    quality?: number,
  ) => void;
  convertToBlob?: (options?: { type?: string; quality?: number }) => Promise<Blob>;
}

export interface CanvasEngineDeps {
  createCanvas: (width: number, height: number) => CanvasSurfaceLike;
  decodeImage: (blob: Blob) => Promise<CanvasBitmapLike>;
}

export interface RenderedImageOutput {
  outputBlob: Blob;
  thumbnailBlob: Blob;
  mimeType: string;
  format: ExportImageFormat;
  width: number;
  height: number;
}

function defaultCreateCanvas(width: number, height: number): CanvasSurfaceLike {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height) as unknown as CanvasSurfaceLike;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as CanvasSurfaceLike;
}

async function defaultDecodeImage(blob: Blob): Promise<CanvasBitmapLike> {
  if (typeof createImageBitmap === "function") {
    return (await createImageBitmap(blob)) as CanvasBitmapLike;
  }
  throw new Error("Browser tidak mendukung decode gambar client-side.");
}

const DEFAULT_DEPS: CanvasEngineDeps = {
  createCanvas: defaultCreateCanvas,
  decodeImage: defaultDecodeImage,
};

async function canvasToBlob(
  canvas: CanvasSurfaceLike,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  if (typeof canvas.convertToBlob === "function") {
    return canvas.convertToBlob({ type: mimeType, quality });
  }
  if (typeof canvas.toBlob === "function") {
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob?.(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error("Gagal mengonversi kanvas menjadi file gambar."));
          }
        },
        mimeType,
        quality,
      );
    });
  }
  throw new Error("Canvas backend tidak mendukung export Blob.");
}

function cleanupCanvas(canvas: CanvasSurfaceLike): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Draws precomputed placements onto any 2D canvas context.
 */
export function drawWatermarkPlacements(
  ctx: Canvas2DContextLike,
  watermark: CanvasBitmapLike,
  placements: readonly WatermarkPlacement[],
): void {
  for (const placement of placements) {
    if (placement.alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha = placement.alpha;
    ctx.translate(placement.centerX, placement.centerY);
    ctx.rotate(placement.rotationRad);
    ctx.drawImage(
      watermark,
      -placement.width / 2,
      -placement.height / 2,
      placement.width,
      placement.height,
    );
    ctx.restore();
  }
}

/**
 * Generates a WebP thumbnail bounded cleanly inside maxSide pixels (default 400px).
 */
export async function generateThumbnailFromSurface(
  source: CanvasBitmapLike | CanvasSurfaceLike,
  maxSide = 400,
  deps: CanvasEngineDeps = DEFAULT_DEPS,
): Promise<Blob> {
  const safeW = Math.max(1, source.width);
  const safeH = Math.max(1, source.height);
  const ratio = Math.min(1, maxSide / Math.max(safeW, safeH));
  const thumbW = Math.max(1, Math.round(safeW * ratio));
  const thumbH = Math.max(1, Math.round(safeH * ratio));

  const thumbCanvas = deps.createCanvas(thumbW, thumbH);
  try {
    const ctx = thumbCanvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks 2D thumbnail tidak tersedia.");
    }
    ctx.drawImage(source, 0, 0, thumbW, thumbH);
    return await canvasToBlob(thumbCanvas, "image/webp", 0.82);
  } finally {
    cleanupCanvas(thumbCanvas);
  }
}

/**
 * Renders only a transparent PNG watermark overlay at exact target dimensions.
 * Shared with FFmpegVideoEngine so video overlays match image preview 1:1.
 */
export async function renderWatermarkOverlayPng(
  targetDim: Dimensions,
  watermarkFile: Blob,
  config: WatermarkConfig,
  deps: CanvasEngineDeps = DEFAULT_DEPS,
): Promise<Blob> {
  const wmCheck = validateWatermarkImageFile(watermarkFile);
  if (!wmCheck.valid) {
    throw new Error(wmCheck.error);
  }

  let wmBitmap: CanvasBitmapLike | null = null;
  const overlayCanvas = deps.createCanvas(targetDim.width, targetDim.height);

  try {
    wmBitmap = await deps.decodeImage(watermarkFile);
    const ctx = overlayCanvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks 2D overlay tidak tersedia.");
    }
    ctx.clearRect(0, 0, targetDim.width, targetDim.height);

    const placements = computePlacements(
      targetDim,
      { width: wmBitmap.width, height: wmBitmap.height },
      config,
    );
    drawWatermarkPlacements(ctx, wmBitmap, placements);

    return await canvasToBlob(overlayCanvas, "image/png");
  } finally {
    wmBitmap?.close?.();
    cleanupCanvas(overlayCanvas);
  }
}

/**
 * Renders full-resolution watermarked image (JPG/PNG/WebP) + <= 400px WebP thumbnail entirely client-side.
 */
export async function renderWatermarkedImage(
  sourceFile: Blob,
  watermarkFile: Blob,
  config: WatermarkConfig,
  deps: CanvasEngineDeps = DEFAULT_DEPS,
): Promise<RenderedImageOutput> {
  const srcValidation = validateSourceImageFile(sourceFile);
  if (!srcValidation.valid) {
    throw new Error(srcValidation.error);
  }

  const wmValidation = validateWatermarkImageFile(watermarkFile);
  if (!wmValidation.valid) {
    throw new Error(wmValidation.error);
  }

  let sourceBitmap: CanvasBitmapLike | null = null;
  let watermarkBitmap: CanvasBitmapLike | null = null;
  let canvas: CanvasSurfaceLike | null = null;

  try {
    [sourceBitmap, watermarkBitmap] = await Promise.all([
      deps.decodeImage(sourceFile),
      deps.decodeImage(watermarkFile),
    ]);

    const width = sourceBitmap.width;
    const height = sourceBitmap.height;
    canvas = deps.createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Gagal membuat konteks Canvas 2D.");
    }

    ctx.drawImage(sourceBitmap, 0, 0, width, height);

    const placements = computePlacements(
      { width, height },
      { width: watermarkBitmap.width, height: watermarkBitmap.height },
      config,
    );
    drawWatermarkPlacements(ctx, watermarkBitmap, placements);

    const mimeType = formatToMimeType(config.imageFormat);
    const quality =
      config.imageFormat === "png" ? undefined : config.jpegQuality;
    const outputBlob = await canvasToBlob(canvas, mimeType, quality);
    const thumbnailBlob = await generateThumbnailFromSurface(canvas, 400, deps);

    return {
      outputBlob,
      thumbnailBlob,
      mimeType,
      format: config.imageFormat,
      width,
      height,
    };
  } finally {
    sourceBitmap?.close?.();
    watermarkBitmap?.close?.();
    if (canvas) {
      cleanupCanvas(canvas);
    }
  }
}
