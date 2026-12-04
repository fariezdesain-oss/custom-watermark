import type {
  WatermarkConfig,
  WatermarkPositionPreset,
} from "@/core/domain/watermark-config";

export interface Dimensions {
  width: number;
  height: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface WatermarkPlacement {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  rotationRad: number;
  alpha: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes rendered watermark pixel dimensions while preserving original aspect ratio.
 */
export function computeWatermarkDrawSize(
  mediaDim: Dimensions,
  watermarkDim: Dimensions,
  scalePercent: number,
): Dimensions {
  const safeMediaWidth = Math.max(1, mediaDim.width);
  const safeWmWidth = Math.max(1, watermarkDim.width);
  const safeWmHeight = Math.max(1, watermarkDim.height);
  const aspectRatio = safeWmHeight / safeWmWidth;
  const clampedScale = clamp(scalePercent, 5, 100);

  const width = (safeMediaWidth * clampedScale) / 100;
  const height = width * aspectRatio;
  return { width, height };
}

/**
 * Converts a semantic position preset and margin percentage into normalized center coordinates (0..1).
 */
export function presetToNormalizedCenter(
  preset: Exclude<WatermarkPositionPreset, "custom">,
  mediaDim: Dimensions,
  drawDim: Dimensions,
  marginPercent: number,
): { xRatio: number; yRatio: number } {
  const safeW = Math.max(1, mediaDim.width);
  const safeH = Math.max(1, mediaDim.height);
  const marginX = safeW * (clamp(marginPercent, 0, 20) / 100);
  const marginY = safeH * (clamp(marginPercent, 0, 20) / 100);

  const rawLeftX = clamp((marginX + drawDim.width / 2) / safeW, 0, 1);
  const rawRightX = clamp((safeW - marginX - drawDim.width / 2) / safeW, 0, 1);
  const rawTopY = clamp((marginY + drawDim.height / 2) / safeH, 0, 1);
  const rawBottomY = clamp((safeH - marginY - drawDim.height / 2) / safeH, 0, 1);

  const leftX = rawLeftX > rawRightX ? 0.5 : rawLeftX;
  const rightX = rawLeftX > rawRightX ? 0.5 : rawRightX;
  const topY = rawTopY > rawBottomY ? 0.5 : rawTopY;
  const bottomY = rawTopY > rawBottomY ? 0.5 : rawBottomY;

  const horizontalMap: Record<WatermarkPositionPreset, number> = {
    "top-left": leftX,
    "middle-left": leftX,
    "bottom-left": leftX,
    "top-center": 0.5,
    center: 0.5,
    "bottom-center": 0.5,
    "top-right": rightX,
    "middle-right": rightX,
    "bottom-right": rightX,
    custom: 0.5,
  };

  const verticalMap: Record<WatermarkPositionPreset, number> = {
    "top-left": topY,
    "top-center": topY,
    "top-right": topY,
    "middle-left": 0.5,
    center: 0.5,
    "middle-right": 0.5,
    "bottom-left": bottomY,
    "bottom-center": bottomY,
    "bottom-right": bottomY,
    custom: 0.5,
  };

  return {
    xRatio: horizontalMap[preset],
    yRatio: verticalMap[preset],
  };
}

function computeTilingStep(
  mediaWidth: number,
  drawSize: Dimensions,
  config: Pick<WatermarkConfig, "tileSpacingPercent" | "protectionLevel">,
): { stepX: number; stepY: number } {
  const rawGapPx = Math.max(
    8,
    mediaWidth * (clamp(config.tileSpacingPercent, 5, 100) / 100),
  );

  if (config.protectionLevel === "max") {
    const gapX = Math.min(rawGapPx * 0.35, Math.max(8, drawSize.width * 0.28));
    const gapY = Math.min(rawGapPx * 0.28, Math.max(8, drawSize.height * 0.45));
    return {
      stepX: Math.max(20, drawSize.width * 0.88 + gapX),
      stepY: Math.max(18, drawSize.height * 1.15 + gapY),
    };
  }

  if (config.protectionLevel === "anti-ai") {
    const gapX = rawGapPx * 0.68;
    return {
      stepX: Math.max(24, drawSize.width + gapX),
      stepY: Math.max(22, drawSize.height + gapX * 0.6),
    };
  }

  return {
    stepX: Math.max(24, drawSize.width + rawGapPx),
    stepY: Math.max(24, drawSize.height + rawGapPx * 0.85),
  };
}

/**
 * Single source of truth computing exact watermark placements for live preview,
 * full-res Canvas export, and transparent video overlay generation.
 */
export function computePlacements(
  mediaDim: Dimensions,
  watermarkDim: Dimensions,
  config: WatermarkConfig,
): WatermarkPlacement[] {
  const safeMediaDim: Dimensions = {
    width: Math.max(1, mediaDim.width),
    height: Math.max(1, mediaDim.height),
  };
  const drawSize = computeWatermarkDrawSize(
    safeMediaDim,
    watermarkDim,
    config.scalePercent,
  );
  const rotationRad = (config.rotationDeg * Math.PI) / 180;
  const alpha = clamp(config.opacity, 0, 100) / 100;

  if (config.mode === "single") {
    const anchor =
      config.positionPreset === "custom"
        ? {
            xRatio: clamp(config.xRatio, 0, 1),
            yRatio: clamp(config.yRatio, 0, 1),
          }
        : presetToNormalizedCenter(
            config.positionPreset,
            safeMediaDim,
            drawSize,
            config.marginPercent,
          );

    return [
      {
        centerX: anchor.xRatio * safeMediaDim.width,
        centerY: anchor.yRatio * safeMediaDim.height,
        width: drawSize.width,
        height: drawSize.height,
        rotationRad,
        alpha,
      },
    ];
  }

  const { stepX, stepY } = computeTilingStep(
    safeMediaDim.width,
    drawSize,
    config,
  );

  const marginX =
    safeMediaDim.width * (clamp(config.marginPercent, 0, 20) / 100);
  const marginY =
    safeMediaDim.height * (clamp(config.marginPercent, 0, 20) / 100);

  const startX = -stepX + marginX;
  const endX = safeMediaDim.width + stepX - marginX;
  const startY = -stepY + marginY;
  const endY = safeMediaDim.height + stepY - marginY;

  const placements: WatermarkPlacement[] = [];
  let rowIndex = 0;

  for (let y = startY; y <= endY; y += stepY) {
    const rowOffset = rowIndex % 2 === 1 ? stepX * 0.5 : 0;
    for (let x = startX + rowOffset; x <= endX; x += stepX) {
      placements.push({
        centerX: x,
        centerY: y,
        width: drawSize.width,
        height: drawSize.height,
        rotationRad,
        alpha,
      });
    }
    rowIndex += 1;
  }

  return placements;
}

/**
 * Converts a pointer position over a displayed media stage into normalized coordinates (0..1).
 */
export function pointerDeltaToNormalizedPos(
  mediaRect: Rect,
  pointerPos: { x: number; y: number },
): { xRatio: number; yRatio: number } {
  const safeW = Math.max(1, mediaRect.width);
  const safeH = Math.max(1, mediaRect.height);

  return {
    xRatio: clamp((pointerPos.x - mediaRect.left) / safeW, 0, 1),
    yRatio: clamp((pointerPos.y - mediaRect.top) / safeH, 0, 1),
  };
}

/**
 * Computes a clamped scale percentage (5..100%) when dragging a watermark resize corner handle.
 */
export function computeResizeScalePercent(
  mediaRect: Rect,
  watermarkCenterPx: { x: number; y: number },
  pointerPos: { x: number; y: number },
  options?: {
    rotationDeg?: number;
    watermarkAspectRatio?: number;
  },
): number {
  const safeW = Math.max(1, mediaRect.width);
  const dx = pointerPos.x - watermarkCenterPx.x;
  const dy = pointerPos.y - watermarkCenterPx.y;
  const rad = ((options?.rotationDeg ?? 0) * Math.PI) / 180;
  const localX = dx * Math.cos(rad) + dy * Math.sin(rad);
  const localY = -dx * Math.sin(rad) + dy * Math.cos(rad);
  const halfWidthFromX = Math.abs(localX);
  const aspect = options?.watermarkAspectRatio;
  const halfWidthFromY =
    aspect && Number.isFinite(aspect) && aspect > 0
      ? Math.abs(localY) / aspect
      : 0;
  const halfWidthPx = Math.max(halfWidthFromX, halfWidthFromY);
  const nextScale = ((halfWidthPx * 2) / safeW) * 100;
  return Math.round(clamp(nextScale, 5, 100));
}
