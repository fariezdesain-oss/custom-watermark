import type { WatermarkConfig } from "@/core/domain";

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

export interface Point {
  x: number;
  y: number;
}

export interface WatermarkPlacement {
  x: number;
  y: number;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  rotationDeg: number;
  opacity: number;
}

const MAX_TILING_INSTANCES = 400;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function hasValidDimensions(dim: Dimensions): boolean {
  return (
    Number.isFinite(dim.width) &&
    Number.isFinite(dim.height) &&
    dim.width > 0 &&
    dim.height > 0
  );
}

/**
 * Computes rendered watermark pixel dimensions preserving original aspect ratio.
 */
export function computeWatermarkBox(
  mediaDim: Dimensions,
  watermarkDim: Dimensions,
  scalePercent: number
): Dimensions {
  if (!hasValidDimensions(mediaDim) || !hasValidDimensions(watermarkDim)) {
    return { width: 0, height: 0 };
  }
  const safeScale = clamp(scalePercent, 5, 100);
  const width = (safeScale / 100) * mediaDim.width;
  const height = width * (watermarkDim.height / watermarkDim.width);
  return { width, height };
}

/**
 * Resolves normalized center coordinates (xRatio, yRatio in 0..1) for Mode Single.
 */
export function computeSingleCenterRatios(
  mediaDim: Dimensions,
  wmBox: Dimensions,
  config: Pick<
    WatermarkConfig,
    "positionPreset" | "xRatio" | "yRatio" | "marginPercent"
  >
): { xRatio: number; yRatio: number } {
  if (!hasValidDimensions(mediaDim)) {
    return { xRatio: 0.5, yRatio: 0.5 };
  }

  if (config.positionPreset === "custom") {
    return {
      xRatio: clamp(config.xRatio, 0, 1),
      yRatio: clamp(config.yRatio, 0, 1),
    };
  }

  if (config.positionPreset === "center") {
    return { xRatio: 0.5, yRatio: 0.5 };
  }

  const safeMarginPct = clamp(config.marginPercent, 0, 20);
  const marginPx = (safeMarginPct / 100) * Math.min(mediaDim.width, mediaDim.height);

  const halfW = wmBox.width / 2;
  const halfH = wmBox.height / 2;

  const leftCenter = clamp(marginPx + halfW, 0, mediaDim.width);
  const rightCenter = clamp(mediaDim.width - marginPx - halfW, 0, mediaDim.width);
  const topCenter = clamp(marginPx + halfH, 0, mediaDim.height);
  const bottomCenter = clamp(mediaDim.height - marginPx - halfH, 0, mediaDim.height);

  let cx = mediaDim.width / 2;
  let cy = mediaDim.height / 2;

  switch (config.positionPreset) {
    case "top-left":
      cx = leftCenter;
      cy = topCenter;
      break;
    case "top-right":
      cx = rightCenter;
      cy = topCenter;
      break;
    case "bottom-left":
      cx = leftCenter;
      cy = bottomCenter;
      break;
    case "bottom-right":
      cx = rightCenter;
      cy = bottomCenter;
      break;
  }

  return {
    xRatio: clamp(cx / mediaDim.width, 0, 1),
    yRatio: clamp(cy / mediaDim.height, 0, 1),
  };
}

/**
 * Single source of truth for computing watermark placements across preview,
 * Canvas image export, and FFmpeg video PNG overlay generation.
 */
export function computePlacements(
  mediaDim: Dimensions,
  watermarkDim: Dimensions,
  config: WatermarkConfig
): WatermarkPlacement[] {
  if (!hasValidDimensions(mediaDim) || !hasValidDimensions(watermarkDim)) {
    return [];
  }

  const wmBox = computeWatermarkBox(mediaDim, watermarkDim, config.scalePercent);
  if (!hasValidDimensions(wmBox)) {
    return [];
  }

  const opacity = clamp(config.opacity, 0, 100) / 100;
  const rotationDeg = clamp(config.rotationDeg, -180, 180);

  if (config.mode === "single") {
    const { xRatio, yRatio } = computeSingleCenterRatios(mediaDim, wmBox, config);
    const centerX = xRatio * mediaDim.width;
    const centerY = yRatio * mediaDim.height;

    return [
      {
        x: centerX - wmBox.width / 2,
        y: centerY - wmBox.height / 2,
        centerX,
        centerY,
        width: wmBox.width,
        height: wmBox.height,
        rotationDeg,
        opacity,
      },
    ];
  }

  // Mode Tiling: staggered grid covering the entire media surface even under rotation
  const spacingPct = clamp(config.tileSpacingPercent, 5, 100);
  const spacingPx = (spacingPct / 100) * Math.min(mediaDim.width, mediaDim.height);
  const stepX = Math.max(wmBox.width + spacingPx, 16);
  const stepY = Math.max(wmBox.height + spacingPx, 16);
  const bleed = Math.hypot(wmBox.width, wmBox.height);

  const placements: WatermarkPlacement[] = [];
  let rowIndex = 0;

  for (
    let cy = -bleed * 0.5 + wmBox.height / 2;
    cy <= mediaDim.height + bleed * 0.5 && placements.length < MAX_TILING_INSTANCES;
    cy += stepY
  ) {
    const rowOffset = rowIndex % 2 === 1 ? stepX * 0.5 : 0;
    for (
      let cx = -bleed * 0.5 - stepX * 0.5 + rowOffset + wmBox.width / 2;
      cx <= mediaDim.width + bleed * 0.5 && placements.length < MAX_TILING_INSTANCES;
      cx += stepX
    ) {
      placements.push({
        x: cx - wmBox.width / 2,
        y: cy - wmBox.height / 2,
        centerX: cx,
        centerY: cy,
        width: wmBox.width,
        height: wmBox.height,
        rotationDeg,
        opacity,
      });
    }
    rowIndex += 1;
  }

  return placements;
}

/**
 * Converts a pointer drag delta in preview pixels into normalized (0..1) center ratios.
 */
export function pointerDeltaToNormalizedPos(
  mediaRect: Rect,
  currentPos: Pick<WatermarkConfig, "xRatio" | "yRatio">,
  deltaPx: Point
): { xRatio: number; yRatio: number } {
  if (mediaRect.width <= 0 || mediaRect.height <= 0) {
    return {
      xRatio: clamp(currentPos.xRatio, 0, 1),
      yRatio: clamp(currentPos.yRatio, 0, 1),
    };
  }

  return {
    xRatio: clamp(currentPos.xRatio + deltaPx.x / mediaRect.width, 0, 1),
    yRatio: clamp(currentPos.yRatio + deltaPx.y / mediaRect.height, 0, 1),
  };
}

/**
 * Converts an absolute pointer coordinate on the preview element into normalized (0..1) ratios.
 */
export function pointerPointToNormalizedPos(
  mediaRect: Rect,
  pointerPos: Point
): { xRatio: number; yRatio: number } {
  if (mediaRect.width <= 0 || mediaRect.height <= 0) {
    return { xRatio: 0.5, yRatio: 0.5 };
  }

  return {
    xRatio: clamp((pointerPos.x - mediaRect.left) / mediaRect.width, 0, 1),
    yRatio: clamp((pointerPos.y - mediaRect.top) / mediaRect.height, 0, 1),
  };
}

/**
 * Converts a corner resize drag width delta into a clamped scalePercent (5..100).
 */
export function resizeDeltaToScalePercent(
  mediaRect: Rect,
  currentScalePercent: number,
  deltaWidthPx: number
): number {
  if (mediaRect.width <= 0) {
    return clamp(currentScalePercent, 5, 100);
  }
  const deltaPct = (deltaWidthPx / mediaRect.width) * 100;
  return Number(clamp(currentScalePercent + deltaPct, 5, 100).toFixed(2));
}

