import {
  formatToMimeType,
  validateSourceImageFile,
  validateWatermarkImageFile,
  type ExportImageFormat,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import {
  drawAntiAiWatermarkPlacements,
} from "@/core/watermark/anti-ai-engine";
import { embedForensicWatermark } from "@/core/watermark/forensic-dct";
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
  fillStyle?: string;
  fillRect?: (x: number, y: number, w: number, h: number) => void;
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
  globalCompositeOperation?: GlobalCompositeOperation | string;
  imageSmoothingEnabled?: boolean;
  imageSmoothingQuality?: ImageSmoothingQuality;
  strokeStyle?: string;
  lineWidth?: number;
  beginPath?: () => void;
  moveTo?: (x: number, y: number) => void;
  lineTo?: (x: number, y: number) => void;
  stroke?: () => void;
  getImageData?: (
    sx: number,
    sy: number,
    sw: number,
    sh: number,
  ) => { data: Uint8ClampedArray; width: number; height: number };
  putImageData?: (
    imagedata: ImageData,
    dx: number,
    dy: number,
  ) => void;
}

export interface CanvasBlobSurfaceLike {
  width: number;
  height: number;
  toBlob?: (
    callback: (blob: Blob | null) => void,
    type?: string,
    quality?: number,
  ) => void;
  convertToBlob?: (options?: { type?: string; quality?: number }) => Promise<Blob>;
}

export interface CanvasSurfaceLike extends CanvasBlobSurfaceLike {
  getContext: (type: "2d") => Canvas2DContextLike | null;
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

export function createCanvasSurface(
  width: number,
  height: number,
): CanvasSurfaceLike {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height) as unknown as CanvasSurfaceLike;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as CanvasSurfaceLike;
}

export async function defaultDecodeImage(blob: Blob): Promise<CanvasBitmapLike> {
  if (typeof createImageBitmap === "function") {
    return (await createImageBitmap(blob)) as CanvasBitmapLike;
  }
  if (typeof Image !== "undefined" && typeof URL !== "undefined") {
    return new Promise<CanvasBitmapLike>((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const drawableImg = img as HTMLImageElement & { close?: () => void };
        drawableImg.width = img.naturalWidth;
        drawableImg.height = img.naturalHeight;
        drawableImg.close = () => {
          drawableImg.src = "";
        };
        resolve(drawableImg);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Gagal mendekode gambar di browser."));
      };
      img.src = url;
    });
  }
  throw new Error("Browser tidak mendukung decode gambar client-side.");
}

const DEFAULT_DEPS: CanvasEngineDeps = {
  createCanvas: createCanvasSurface,
  decodeImage: defaultDecodeImage,
};

export async function canvasSurfaceToBlob(
  canvas: CanvasBlobSurfaceLike,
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

export function cleanupCanvasSurface(canvas: Pick<CanvasBlobSurfaceLike, "width" | "height">): void {
  canvas.width = 0;
  canvas.height = 0;
}

function enableHighQualitySmoothing(ctx: Canvas2DContextLike): void {
  if ("imageSmoothingEnabled" in ctx || typeof ctx.drawImage === "function") {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
  }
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
    enableHighQualitySmoothing(ctx);
    ctx.drawImage(source, 0, 0, thumbW, thumbH);
    return await canvasSurfaceToBlob(thumbCanvas, "image/webp", 0.82);
  } finally {
    cleanupCanvasSurface(thumbCanvas);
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
  const safeW = Math.max(1, Math.round(targetDim.width));
  const safeH = Math.max(1, Math.round(targetDim.height));
  const overlayCanvas = deps.createCanvas(safeW, safeH);

  try {
    wmBitmap = await deps.decodeImage(watermarkFile);
    if (wmBitmap.width <= 0 || wmBitmap.height <= 0) {
      throw new Error("Dimensi file watermark tidak valid.");
    }
    const ctx = overlayCanvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks 2D overlay tidak tersedia.");
    }
    enableHighQualitySmoothing(ctx);
    ctx.clearRect(0, 0, safeW, safeH);

    const placements = computePlacements(
      { width: safeW, height: safeH },
      { width: wmBitmap.width, height: wmBitmap.height },
      config,
    );
    drawAntiAiWatermarkPlacements(ctx, wmBitmap, placements, config, {
      width: safeW,
      height: safeH,
    });

    return await canvasSurfaceToBlob(overlayCanvas, "image/png");
  } finally {
    wmBitmap?.close?.();
    cleanupCanvasSurface(overlayCanvas);
  }
}

/**
 * Renders a video watermark PNG overlay tailored to the active videoMotionMode:
 * - static: full-frame overlay matching preview 1:1
 * - floating / zone-hop (single): tight rotated sprite PNG animated by FFmpeg
 * - floating / zone-hop (tiling): oversized 1.35x tiling canvas for edge-safe panning
 */
export async function renderWatermarkVideoOverlayPng(
  targetDim: Dimensions,
  watermarkFile: Blob,
  config: WatermarkConfig,
  deps: CanvasEngineDeps = DEFAULT_DEPS,
): Promise<Blob> {
  if (config.videoMotionMode === "static") {
    return renderWatermarkOverlayPng(targetDim, watermarkFile, config, deps);
  }

  const wmCheck = validateWatermarkImageFile(watermarkFile);
  if (!wmCheck.valid) {
    throw new Error(wmCheck.error);
  }

  let wmBitmap: CanvasBitmapLike | null = null;
  let spriteCanvas: CanvasSurfaceLike | null = null;
  const safeW = Math.max(1, Math.round(targetDim.width));
  const safeH = Math.max(1, Math.round(targetDim.height));

  try {
    wmBitmap = await deps.decodeImage(watermarkFile);
    if (wmBitmap.width <= 0 || wmBitmap.height <= 0) {
      throw new Error("Dimensi file watermark tidak valid.");
    }

    if (config.mode === "tiling") {
      const overW = Math.max(safeW + 32, Math.round(safeW * 1.35));
      const overH = Math.max(safeH + 32, Math.round(safeH * 1.35));
      spriteCanvas = deps.createCanvas(overW, overH);
      const ctx = spriteCanvas.getContext("2d");
      if (!ctx) {
        throw new Error("Konteks 2D overlay video tidak tersedia.");
      }
      enableHighQualitySmoothing(ctx);
      ctx.clearRect(0, 0, overW, overH);
      const placements = computePlacements(
        { width: overW, height: overH },
        { width: wmBitmap.width, height: wmBitmap.height },
        config,
      );
      drawAntiAiWatermarkPlacements(ctx, wmBitmap, placements, config, {
        width: overW,
        height: overH,
      });
      return await canvasSurfaceToBlob(spriteCanvas, "image/png");
    }

    const placements = computePlacements(
      { width: safeW, height: safeH },
      { width: wmBitmap.width, height: wmBitmap.height },
      config,
    );
    const primary = placements[0];
    if (!primary) {
      return renderWatermarkOverlayPng(targetDim, watermarkFile, config, deps);
    }

    const absCos = Math.abs(Math.cos(primary.rotationRad));
    const absSin = Math.abs(Math.sin(primary.rotationRad));
    const spriteW = Math.max(
      8,
      Math.ceil(primary.width * absCos + primary.height * absSin) + 12,
    );
    const spriteH = Math.max(
      8,
      Math.ceil(primary.width * absSin + primary.height * absCos) + 12,
    );

    spriteCanvas = deps.createCanvas(spriteW, spriteH);
    const ctx = spriteCanvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks 2D sprite overlay tidak tersedia.");
    }
    enableHighQualitySmoothing(ctx);
    ctx.clearRect(0, 0, spriteW, spriteH);

    drawAntiAiWatermarkPlacements(
      ctx,
      wmBitmap,
      [
        {
          ...primary,
          centerX: spriteW / 2,
          centerY: spriteH / 2,
        },
      ],
      config,
      { width: safeW, height: safeH },
      { skipMicroGrid: true },
    );

    return await canvasSurfaceToBlob(spriteCanvas, "image/png");
  } finally {
    wmBitmap?.close?.();
    if (spriteCanvas) {
      cleanupCanvasSurface(spriteCanvas);
    }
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
    if (
      width <= 0 ||
      height <= 0 ||
      watermarkBitmap.width <= 0 ||
      watermarkBitmap.height <= 0
    ) {
      throw new Error("Dimensi gambar atau watermark tidak valid (0x0).");
    }

    canvas = deps.createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Gagal membuat konteks Canvas 2D.");
    }
    enableHighQualitySmoothing(ctx);

    if (config.imageFormat === "jpg" && typeof ctx.fillRect === "function") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);
    }

    ctx.drawImage(sourceBitmap, 0, 0, width, height);

    const placements = computePlacements(
      { width, height },
      { width: watermarkBitmap.width, height: watermarkBitmap.height },
      config,
    );
    drawAntiAiWatermarkPlacements(ctx, watermarkBitmap, placements, config, {
      width,
      height,
    });

    const shouldEmbedForensic =
      config.forensicEnabled || config.protectionLevel !== "standard";
    if (
      shouldEmbedForensic &&
      typeof ctx.getImageData === "function" &&
      typeof ctx.putImageData === "function"
    ) {
      const imageData = ctx.getImageData(0, 0, width, height);
      const embedded = embedForensicWatermark(
        imageData.data,
        width,
        height,
        {
          ownerTag: config.forensicOwnerTag || "WATERMARK-STUDIO",
          protectionLevel: config.protectionLevel,
          resizeResistant:
            config.forensicResizeResistant || config.protectionLevel === "max",
        },
      );
      if (embedded) {
        ctx.putImageData(imageData as ImageData, 0, 0);
      }
    }

    sourceBitmap.close?.();
    sourceBitmap = null;
    watermarkBitmap.close?.();
    watermarkBitmap = null;

    const mimeType = formatToMimeType(config.imageFormat);
    const quality =
      config.imageFormat === "png"
        ? undefined
        : shouldEmbedForensic
          ? Math.max(0.92, config.jpegQuality)
          : config.jpegQuality;
    const outputBlob = await canvasSurfaceToBlob(canvas, mimeType, quality);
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
      cleanupCanvasSurface(canvas);
    }
  }
}
