import type { WatermarkConfig } from "@/core/domain/watermark-config";
import type {
  CanvasBitmapLike,
  Canvas2DContextLike,
} from "@/core/media/canvas-engine";
import type { Dimensions, WatermarkPlacement } from "./layout-engine";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes a deterministic PRNG seed from watermark parameters and target dimensions.
 */
export function buildAntiAiSeed(
  config: Pick<
    WatermarkConfig,
    | "mode"
    | "scalePercent"
    | "opacity"
    | "rotationDeg"
    | "protectionLevel"
    | "forensicOwnerTag"
  >,
  width: number,
  height: number,
): number {
  let h = 2166136261 >>> 0;
  const input = `${width}x${height}:${config.mode}:${config.scalePercent}:${config.opacity}:${config.rotationDeg}:${config.protectionLevel}:${config.forensicOwnerTag}`;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

/**
 * Perturbs placement geometry and opacity deterministically to defeat template subtraction and uniform reverse-alpha attacks.
 */
export function perturbPlacementsForAntiAi(
  placements: readonly WatermarkPlacement[],
  config: WatermarkConfig,
  seed: number,
): WatermarkPlacement[] {
  if (config.protectionLevel === "standard" || placements.length === 0) {
    return placements.map((p) => ({ ...p }));
  }

  const rand = mulberry32(seed);
  const isMax = config.protectionLevel === "max";
  const isTiling = config.mode === "tiling";

  const posJitterRatio = isTiling ? (isMax ? 0.08 : 0.045) : 0;
  const scaleSpan = isTiling ? (isMax ? 0.12 : 0.06) : isMax ? 0.04 : 0.02;
  const rotSpanDeg = isTiling ? (isMax ? 11 : 6) : isMax ? 3 : 1.5;
  const alphaSpan = isMax ? 0.16 : 0.1;

  return placements.map((p) => {
    const rScale = 1 + (rand() * 2 - 1) * scaleSpan;
    const rRotRad = ((rand() * 2 - 1) * rotSpanDeg * Math.PI) / 180;
    const rDx = (rand() * 2 - 1) * posJitterRatio * p.width;
    const rDy = (rand() * 2 - 1) * posJitterRatio * p.height;
    const rAlphaFactor = 1 + (rand() * 2 - 1) * alphaSpan;

    const nextAlpha = Math.max(0.12, Math.min(1, p.alpha * rAlphaFactor));

    return {
      centerX: p.centerX + rDx,
      centerY: p.centerY + rDy,
      width: Math.max(1, p.width * rScale),
      height: Math.max(1, p.height * rScale),
      rotationRad: p.rotationRad + rRotRad,
      alpha: nextAlpha,
    };
  });
}

/**
 * Draws a subtle alternating dual-tone diagonal micro-grid across the canvas in `max` protection mode
 * so AI inpainters face high-frequency structural discontinuity behind the watermark.
 */
export function drawAntiAiMicroGrid(
  ctx: Canvas2DContextLike,
  width: number,
  height: number,
  config: WatermarkConfig,
  seed: number,
): void {
  if (
    config.protectionLevel !== "max" ||
    typeof ctx.beginPath !== "function" ||
    typeof ctx.moveTo !== "function" ||
    typeof ctx.lineTo !== "function" ||
    typeof ctx.stroke !== "function"
  ) {
    return;
  }

  const rand = mulberry32(seed ^ 0x9e3779b9);
  const step = Math.max(56, Math.min(160, Math.round(Math.min(width, height) / 9)));
  const offset = Math.round(rand() * (step * 0.5));
  const strokeW = Math.max(1, Math.round(Math.min(width, height) / 720));

  ctx.save();
  if ("globalCompositeOperation" in ctx) {
    ctx.globalCompositeOperation = "overlay";
  }
  ctx.lineWidth = strokeW;

  let index = 0;
  for (let x = -height + offset; x < width + height; x += step) {
    ctx.globalAlpha = index % 2 === 0 ? 0.08 : 0.06;
    ctx.strokeStyle =
      index % 2 === 0
        ? "rgba(255, 255, 255, 0.9)"
        : "rgba(29, 26, 74, 0.85)";
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + height * 0.65, height);
    ctx.stroke();
    index += 1;
  }

  ctx.restore();
}

function drawSingleRotatedPass(
  ctx: Canvas2DContextLike,
  watermark: CanvasBitmapLike,
  placement: WatermarkPlacement,
  alpha: number,
  dx = 0,
  dy = 0,
  compositeOp?: string,
): void {
  if (alpha <= 0) return;
  ctx.save();
  if (compositeOp && "globalCompositeOperation" in ctx) {
    ctx.globalCompositeOperation = compositeOp;
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(placement.centerX + dx, placement.centerY + dy);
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

/**
 * Composites watermark placements with adaptive luminance blending, per-tile perturbation,
 * micro-echo, and structural micro-grid according to `config.protectionLevel`.
 */
export function drawAntiAiWatermarkPlacements(
  ctx: Canvas2DContextLike,
  watermark: CanvasBitmapLike,
  placements: readonly WatermarkPlacement[],
  config: WatermarkConfig,
  dims: Dimensions,
  options?: { skipMicroGrid?: boolean },
): void {
  if (config.protectionLevel === "standard") {
    for (const placement of placements) {
      drawSingleRotatedPass(ctx, watermark, placement, placement.alpha);
    }
    return;
  }

  const seed = buildAntiAiSeed(config, dims.width, dims.height);
  const perturbed = perturbPlacementsForAntiAi(placements, config, seed);
  const isMax = config.protectionLevel === "max";

  if (isMax && !options?.skipMicroGrid) {
    drawAntiAiMicroGrid(ctx, dims.width, dims.height, config, seed);
  }

  for (const placement of perturbed) {
    if (placement.alpha <= 0) continue;

    if (isMax) {
      // Micro-echo creates dual-tone edge ambiguity against edge-preserving AI inpainting
      drawSingleRotatedPass(
        ctx,
        watermark,
        placement,
        placement.alpha * 0.24,
        1.5,
        1.5,
        "screen",
      );
    }

    // Luminance-coupled overlay pass defeats uniform inverse-alpha math
    drawSingleRotatedPass(
      ctx,
      watermark,
      placement,
      placement.alpha * (isMax ? 0.5 : 0.42),
      0,
      0,
      "overlay",
    );

    // Base pass retains readable watermark contrast over bright or flat regions
    drawSingleRotatedPass(
      ctx,
      watermark,
      placement,
      placement.alpha * (isMax ? 0.72 : 0.78),
      0,
      0,
      "source-over",
    );
  }
}
