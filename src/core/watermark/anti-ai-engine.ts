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
 * Draws a dense multi-angle alternating tri-tone diagonal micro-grid across the canvas in `max` protection mode
 * so AI inpainters face high-frequency structural and chromatic discontinuity across the entire frame.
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
  const minDim = Math.min(width, height);
  const step = Math.max(18, Math.min(36, Math.round(minDim / 24)));
  const offset = Math.round(rand() * (step * 0.5));
  const strokeW = Math.max(1, Math.round(minDim / 640));
  const palette = [
    "rgba(255, 255, 255, 0.9)",
    "rgba(29, 26, 74, 0.88)",
    "rgba(255, 95, 168, 0.78)",
  ] as const;

  ctx.save();
  if ("globalCompositeOperation" in ctx) {
    ctx.globalCompositeOperation = "overlay";
  }
  ctx.lineWidth = strokeW;

  let index = 0;
  for (let x = -height + offset; x < width + height; x += step) {
    const jitter = (rand() - 0.5) * 4;
    ctx.globalAlpha = index % 2 === 0 ? 0.15 : 0.11;
    ctx.strokeStyle = palette[index % palette.length];
    ctx.beginPath();
    ctx.moveTo(x + jitter, 0);
    ctx.lineTo(x + height * 0.65 - jitter, height);
    ctx.stroke();

    ctx.globalAlpha = index % 2 === 0 ? 0.1 : 0.14;
    ctx.strokeStyle = palette[(index + 1) % palette.length];
    ctx.beginPath();
    ctx.moveTo(x - jitter, height);
    ctx.lineTo(x + height * 0.55 + jitter, 0);
    ctx.stroke();
    index += 1;
  }

  const hStep = Math.max(22, Math.round(step * 1.35));
  for (let y = offset; y < height; y += hStep) {
    const yJitter = (rand() - 0.5) * 3;
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = palette[index % palette.length];
    ctx.beginPath();
    ctx.moveTo(0, y + yJitter);
    ctx.lineTo(width, y - yJitter);
    ctx.stroke();
    index += 1;
  }

  ctx.restore();
}

/**
 * Draws a localized high-frequency cross-hatch and micro-stipple field across and slightly beyond
 * a single placement bounding box to fragment AI segmentation mask edges.
 */
function drawPlacementDisruptionField(
  ctx: Canvas2DContextLike,
  placement: WatermarkPlacement,
  rand: () => number,
): void {
  if (
    typeof ctx.beginPath !== "function" ||
    typeof ctx.moveTo !== "function" ||
    typeof ctx.lineTo !== "function" ||
    typeof ctx.stroke !== "function"
  ) {
    return;
  }

  const padW = placement.width * 1.24;
  const padH = placement.height * 1.38;
  const halfW = padW / 2;
  const halfH = padH / 2;
  const localStep = Math.max(
    7,
    Math.min(18, Math.round(Math.min(padW, padH) / 5)),
  );

  ctx.save();
  ctx.translate(placement.centerX, placement.centerY);
  ctx.rotate(placement.rotationRad);
  if ("globalCompositeOperation" in ctx) {
    ctx.globalCompositeOperation = "overlay";
  }
  ctx.lineWidth = 1;

  let idx = 0;
  for (let x = -halfW - halfH; x <= halfW + halfH; x += localStep) {
    const j = (rand() - 0.5) * 2.5;
    ctx.globalAlpha = idx % 2 === 0 ? 0.2 : 0.14;
    ctx.strokeStyle =
      idx % 3 === 0
        ? "rgba(255, 95, 168, 0.85)"
        : idx % 2 === 0
          ? "rgba(255, 255, 255, 0.9)"
          : "rgba(29, 26, 74, 0.88)";
    ctx.beginPath();
    ctx.moveTo(Math.max(-halfW, x + j), -halfH);
    ctx.lineTo(Math.min(halfW, x + padH * 0.5 - j), halfH);
    ctx.stroke();
    idx += 1;
  }

  if (typeof ctx.fillRect === "function") {
    if ("globalCompositeOperation" in ctx) {
      ctx.globalCompositeOperation = "difference";
    }
    const stippleCount = Math.min(36, Math.max(12, Math.round((padW * padH) / 450)));
    for (let s = 0; s < stippleCount; s += 1) {
      const sx = (rand() * 2 - 1) * halfW;
      const sy = (rand() * 2 - 1) * halfH;
      ctx.globalAlpha = 0.08 + rand() * 0.08;
      ctx.fillStyle = s % 2 === 0 ? "#FFFFFF" : "#FF5FA8";
      ctx.fillRect(sx, sy, 2, 2);
    }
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

  const localRand = mulberry32(seed ^ 0x517cc1b7);

  for (const placement of perturbed) {
    if (placement.alpha <= 0) continue;

    if (isMax) {
      drawPlacementDisruptionField(ctx, placement, localRand);

      // Counter-chromatic difference echo disrupts edge-preserving AI mask segmentation
      drawSingleRotatedPass(
        ctx,
        watermark,
        placement,
        placement.alpha * 0.16,
        -2,
        -1.5,
        "difference",
      );

      // Micro-echo creates dual-tone edge ambiguity against edge-preserving AI inpainting
      drawSingleRotatedPass(
        ctx,
        watermark,
        placement,
        placement.alpha * 0.28,
        2,
        1.5,
        "screen",
      );
    }

    // Luminance-coupled overlay pass defeats uniform inverse-alpha math
    drawSingleRotatedPass(
      ctx,
      watermark,
      placement,
      placement.alpha * (isMax ? 0.55 : 0.42),
      0,
      0,
      "overlay",
    );

    // Base pass retains readable watermark contrast over bright or flat regions
    drawSingleRotatedPass(
      ctx,
      watermark,
      placement,
      placement.alpha * (isMax ? 0.78 : 0.78),
      0,
      0,
      "source-over",
    );
  }
}
