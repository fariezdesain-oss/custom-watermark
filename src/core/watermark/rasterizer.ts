import {
  buildSignatureWatermarkName,
  buildTextWatermarkName,
  computeLinearGradientCoords,
  parseSignatureWatermarkSpec,
  parseTextWatermarkSpec,
  type SignaturePoint,
  type SignatureStroke,
  type SignatureWatermarkSpec,
  type TextWatermarkSpec,
  type WatermarkFillConfig,
} from "@/core/domain/watermark-asset";
import {
  canvasSurfaceToBlob,
  cleanupCanvasSurface,
  createCanvasSurface,
} from "@/core/media/canvas-engine";
import { clamp } from "@/core/watermark/layout-engine";
import {
  getSignatureStyleById,
  getTextFontById,
  type SignatureStrokeStyleId,
} from "@/core/watermark/font-catalog";

export interface RasterizerGradientLike {
  addColorStop: (offset: number, color: string) => void;
}

export interface RasterizerTextMetricsLike {
  width: number;
  actualBoundingBoxLeft?: number;
  actualBoundingBoxRight?: number;
  actualBoundingBoxAscent?: number;
  actualBoundingBoxDescent?: number;
}

export interface RasterizerCanvas2DLike {
  clearRect: (x: number, y: number, w: number, h: number) => void;
  save: () => void;
  restore: () => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) => void;
  closePath: () => void;
  fill: () => void;
  stroke: () => void;
  arc: (
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
  ) => void;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  fillText: (text: string, x: number, y: number) => void;
  measureText: (text: string) => RasterizerTextMetricsLike;
  createLinearGradient: (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ) => RasterizerGradientLike;
  drawImage: (
    image: RasterizerSurfaceLike,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ) => void;
  font: string;
  fillStyle: string | RasterizerGradientLike;
  strokeStyle: string | RasterizerGradientLike;
  lineWidth: number;
  lineCap: "butt" | "round" | "square";
  lineJoin: "bevel" | "round" | "miter";
  textBaseline: "alphabetic" | "top" | "hanging" | "middle" | "ideographic" | "bottom";
  textAlign: "left" | "right" | "center" | "start" | "end";
  globalCompositeOperation: string;
}

export interface RasterizerSurfaceLike {
  width: number;
  height: number;
  getContext: (type: "2d") => RasterizerCanvas2DLike | null;
  toBlob?: (
    callback: (blob: Blob | null) => void,
    type?: string,
    quality?: number,
  ) => void;
  convertToBlob?: (options?: { type?: string; quality?: number }) => Promise<Blob>;
}

export interface RasterizerDeps {
  createCanvas: (width: number, height: number) => RasterizerSurfaceLike;
  resolveFontFamily: (cssVar: string, fallbackFamily: string) => string;
  ensureFontLoaded: (fontSpec: string, sampleText: string) => Promise<void>;
}

export interface RasterizedWatermarkAsset {
  blob: Blob;
  width: number;
  height: number;
  name: string;
}

const MAX_OUTPUT_EDGE_PX = 2048;
const TARGET_TEXT_LONG_EDGE_PX = 1200;
const TARGET_SIGNATURE_LONG_EDGE_PX = 1024;

function defaultCreateCanvas(
  width: number,
  height: number,
): RasterizerSurfaceLike {
  return createCanvasSurface(
    width,
    height,
  ) as unknown as RasterizerSurfaceLike;
}

export function defaultResolveFontFamily(
  cssVar: string,
  fallbackFamily: string,
): string {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return fallbackFamily;
  }
  const value = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(cssVar)
    .trim();
  return value ? `${value}, ${fallbackFamily}` : fallbackFamily;
}

async function defaultEnsureFontLoaded(
  fontSpec: string,
  sampleText: string,
): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) {
    return;
  }
  try {
    await document.fonts.load(fontSpec, sampleText || "Ag");
    await document.fonts.ready;
  } catch {
    // Fallback font remains usable if browser rejects font load check.
  }
}

export const DEFAULT_RASTERIZER_DEPS: RasterizerDeps = {
  createCanvas: defaultCreateCanvas,
  resolveFontFamily: defaultResolveFontFamily,
  ensureFontLoaded: defaultEnsureFontLoaded,
};

function buildCanvasFillStyle(
  ctx: RasterizerCanvas2DLike,
  width: number,
  height: number,
  fill: WatermarkFillConfig,
): string | RasterizerGradientLike {
  if (fill.kind === "solid") {
    return fill.color;
  }
  const { x0, y0, x1, y1 } = computeLinearGradientCoords(
    width,
    height,
    fill.angleDeg,
  );
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, fill.startColor);
  grad.addColorStop(1, fill.endColor);
  return grad;
}

async function rasterizeTypographyLines(
  params: {
    rawText: string;
    cssVar: string;
    fallbackFamily: string;
    fontWeight: string;
    fontStyle: "normal" | "italic";
    fill: WatermarkFillConfig;
    assetName: string;
  },
  deps: RasterizerDeps,
): Promise<RasterizedWatermarkAsset> {
  const lines = params.rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd());
  while (lines.length > 0 && lines[0] === "") {
    lines.shift();
  }
  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  const safeLines = lines.length > 0 ? lines : [params.rawText.trim()];
  const family = deps.resolveFontFamily(params.cssVar, params.fallbackFamily);

  const baseSize = 120;
  const baseFontSpec = `${params.fontStyle} ${params.fontWeight} ${baseSize}px ${family}`;
  await deps.ensureFontLoaded(baseFontSpec, safeLines.join(" "));

  const probeCanvas = deps.createCanvas(16, 16);
  let measuredLines: Array<{
    text: string;
    leftPad: number;
    spanWidth: number;
    ascent: number;
    descent: number;
  }> = [];

  try {
    const probeCtx = probeCanvas.getContext("2d");
    if (!probeCtx) {
      throw new Error("Konteks 2D teks tidak tersedia.");
    }
    probeCtx.font = baseFontSpec;
    probeCtx.textBaseline = "alphabetic";
    probeCtx.textAlign = "left";

    measuredLines = safeLines.map((line) => {
      const m = probeCtx.measureText(line || " ");
      const leftPad = Math.max(0, m.actualBoundingBoxLeft ?? 0);
      const rightEdge = Math.max(m.width, m.actualBoundingBoxRight ?? m.width);
      return {
        text: line,
        leftPad,
        spanWidth: leftPad + rightEdge,
        ascent: Math.max(baseSize * 0.65, m.actualBoundingBoxAscent ?? baseSize * 0.85),
        descent: Math.max(baseSize * 0.18, m.actualBoundingBoxDescent ?? baseSize * 0.25),
      };
    });
  } finally {
    cleanupCanvasSurface(probeCanvas);
  }

  const lineHeight = Math.max(
    Math.ceil(baseSize * 1.375),
    ...measuredLines.map((item) => Math.ceil(item.ascent + item.descent * 1.15)),
  );
  const maxSpan = Math.max(
    64,
    ...measuredLines.map((item) => item.spanWidth),
  );
  const firstAscent = measuredLines[0]?.ascent ?? baseSize * 0.85;
  const lastDescent =
    measuredLines[measuredLines.length - 1]?.descent ?? baseSize * 0.25;
  const totalContentHeight =
    firstAscent + (measuredLines.length - 1) * lineHeight + lastDescent;

  const padX = Math.ceil(baseSize * 0.24);
  const padY = Math.ceil(baseSize * 0.22);
  const rawW = maxSpan + padX * 2;
  const rawH = totalContentHeight + padY * 2;

  const longEdge = Math.max(rawW, rawH);
  const maxScale = MAX_OUTPUT_EDGE_PX / longEdge;
  const minScale = Math.min(0.45, maxScale);
  const scale = clamp(TARGET_TEXT_LONG_EDGE_PX / longEdge, minScale, maxScale);
  const maxAllowedFontSize = Math.max(1, Math.floor(baseSize * maxScale));
  const scaledFontSize = Math.min(
    maxAllowedFontSize,
    Math.max(4, Math.floor(baseSize * scale)),
  );
  const effectiveScale = scaledFontSize / baseSize;

  const outW = Math.max(
    64,
    Math.min(MAX_OUTPUT_EDGE_PX, Math.ceil(rawW * effectiveScale)),
  );
  const outH = Math.max(
    32,
    Math.min(MAX_OUTPUT_EDGE_PX, Math.ceil(rawH * effectiveScale)),
  );

  const outCanvas = deps.createCanvas(outW, outH);
  try {
    const ctx = outCanvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks 2D output teks tidak tersedia.");
    }
    ctx.clearRect(0, 0, outW, outH);
    ctx.font = `${params.fontStyle} ${params.fontWeight} ${scaledFontSize}px ${family}`;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = buildCanvasFillStyle(ctx, outW, outH, params.fill);

    const verticalExtra = Math.max(0, (outH - rawH * effectiveScale) / 2);
    let baselineY = (padY + firstAscent) * effectiveScale + verticalExtra;
    for (const item of measuredLines) {
      const drawX =
        (outW - item.spanWidth * effectiveScale) / 2 +
        item.leftPad * effectiveScale;
      ctx.fillText(item.text, drawX, baselineY);
      baselineY += lineHeight * effectiveScale;
    }

    const blob = await canvasSurfaceToBlob(outCanvas, "image/png");
    return {
      blob,
      width: outW,
      height: outH,
      name: params.assetName,
    };
  } finally {
    cleanupCanvasSurface(outCanvas);
  }
}

/**
 * Rasterizes custom text watermark (`1` color or linear gradient) into a high-resolution transparent PNG Blob.
 */
export async function rasterizeTextWatermark(
  rawSpec: TextWatermarkSpec,
  deps: RasterizerDeps = DEFAULT_RASTERIZER_DEPS,
): Promise<RasterizedWatermarkAsset> {
  const spec = parseTextWatermarkSpec(rawSpec);
  const font = getTextFontById(spec.fontId);

  return rasterizeTypographyLines(
    {
      rawText: spec.text,
      cssVar: font.cssVar,
      fallbackFamily: font.fallbackFamily,
      fontWeight: font.fontWeight,
      fontStyle: font.fontStyle,
      fill: spec.fill,
      assetName: buildTextWatermarkName(spec.text),
    },
    deps,
  );
}

function drawPolylinePath(
  ctx: RasterizerCanvas2DLike,
  points: readonly SignaturePoint[],
  width: number,
  color: string,
): void {
  if (points.length === 0) return;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const first = points[0];
  if (!first) return;
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length; i += 1) {
    const pt = points[i];
    if (pt) ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
}

function drawSmoothCurvePath(
  ctx: RasterizerCanvas2DLike,
  points: readonly SignaturePoint[],
  width: number,
  color: string,
): void {
  if (points.length <= 2) {
    drawPolylinePath(ctx, points, width, color);
    return;
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const first = points[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);

  for (let i = 1; i < points.length - 1; i += 1) {
    const cur = points[i];
    const next = points[i + 1];
    if (!cur || !next) continue;
    const midX = (cur.x + next.x) / 2;
    const midY = (cur.y + next.y) / 2;
    ctx.quadraticCurveTo(cur.x, cur.y, midX, midY);
  }

  const last = points[points.length - 1];
  if (last) ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawVariableWidthStroke(
  ctx: RasterizerCanvas2DLike,
  points: readonly SignaturePoint[],
  baseWidth: number,
  mode: "calligraphy" | "brush",
  color: string,
  coordScale = 1,
): void {
  if (points.length <= 1) {
    drawPolylinePath(ctx, points, baseWidth, color);
    return;
  }

  ctx.fillStyle = color;
  const nibAngleRad = (-35 * Math.PI) / 180;
  const totalCount = points.length;
  const safeCoordScale = Math.max(0.01, coordScale);

  for (let i = 1; i < totalCount; i += 1) {
    const prev = points[i - 1];
    const cur = points[i];
    if (!prev || !cur) continue;

    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    const dist = Math.hypot(dx, dy);
    const dt = Math.max(1, cur.t - prev.t);
    const speed = dist / safeCoordScale / dt;
    const segAngle = Math.atan2(dy, dx);

    let radius: number;
    if (mode === "calligraphy") {
      const nibFactor = 0.48 + 0.85 * Math.abs(Math.sin(segAngle - nibAngleRad));
      const speedFactor = clamp(1.22 - speed * 0.25, 0.55, 1.3);
      radius = (baseWidth * nibFactor * speedFactor) / 2;
    } else {
      const progress = i / (totalCount - 1);
      const edgeTaper = Math.min(
        1,
        Math.min(progress / 0.14, (1 - progress) / 0.18),
      );
      const taper = 0.32 + 0.78 * Math.max(0, edgeTaper);
      const speedFactor = clamp(1.35 - speed * 0.35, 0.45, 1.45);
      radius = (baseWidth * taper * speedFactor) / 2;
    }

    const steps = Math.max(1, Math.ceil(dist / Math.max(1.2, radius * 0.45)));
    for (let s = 0; s <= steps; s += 1) {
      const ratio = s / steps;
      const px = prev.x + dx * ratio;
      const py = prev.y + dy * ratio;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.8, radius), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Draws signature strokes onto a 2D canvas context in solid mask color (`#000000` by default)
 * using the selected stroke adaptation style. Shared between live pad preview and PNG export.
 */
export function drawSignatureStrokesOnContext(
  ctx: RasterizerCanvas2DLike,
  strokes: readonly SignatureStroke[],
  styleId: SignatureStrokeStyleId,
  strokeWidthPx: number,
  scale = 1,
  offsetX = 0,
  offsetY = 0,
  maskColor = "#000000",
): void {
  const scaledWidth = Math.max(1, strokeWidthPx * scale);

  for (const stroke of strokes) {
    const transformed = stroke.points.map((pt) => ({
      x: (pt.x - offsetX) * scale,
      y: (pt.y - offsetY) * scale,
      t: pt.t,
    }));

    switch (styleId) {
      case "original":
        drawPolylinePath(ctx, transformed, scaledWidth, maskColor);
        break;
      case "smooth":
        drawSmoothCurvePath(ctx, transformed, scaledWidth, maskColor);
        break;
      case "marker":
        drawSmoothCurvePath(ctx, transformed, scaledWidth * 1.65, maskColor);
        break;
      case "fineliner":
        drawSmoothCurvePath(
          ctx,
          transformed,
          Math.max(1, scaledWidth * 0.65),
          maskColor,
        );
        break;
      case "calligraphy":
        drawVariableWidthStroke(
          ctx,
          transformed,
          scaledWidth * 1.15,
          "calligraphy",
          maskColor,
          scale,
        );
        break;
      case "brush":
        drawVariableWidthStroke(
          ctx,
          transformed,
          scaledWidth * 1.35,
          "brush",
          maskColor,
          scale,
        );
        break;
    }
  }
}

/**
 * Renders styled signature strokes with solid or linear gradient fill using a unified alpha mask,
 * preventing overlapping-stroke alpha artifacts and keeping gradients continuous across strokes.
 */
export function renderStyledSignatureOnTarget(
  targetCtx: RasterizerCanvas2DLike,
  targetWidth: number,
  targetHeight: number,
  params: {
    strokes: readonly SignatureStroke[];
    styleId: SignatureStrokeStyleId;
    strokeWidthPx: number;
    fill: WatermarkFillConfig;
    scale?: number;
    offsetX?: number;
    offsetY?: number;
  },
  createCanvas: (width: number, height: number) => RasterizerSurfaceLike = defaultCreateCanvas,
): void {
  if (params.strokes.length === 0) return;
  const maskCanvas = createCanvas(targetWidth, targetHeight);
  try {
    const maskCtx = maskCanvas.getContext("2d");
    if (!maskCtx) {
      throw new Error("Konteks 2D mask tanda tangan tidak tersedia.");
    }
    maskCtx.clearRect(0, 0, targetWidth, targetHeight);
    drawSignatureStrokesOnContext(
      maskCtx,
      params.strokes,
      params.styleId,
      params.strokeWidthPx,
      params.scale ?? 1,
      params.offsetX ?? 0,
      params.offsetY ?? 0,
      "#000000",
    );

    maskCtx.save();
    maskCtx.globalCompositeOperation = "source-in";
    maskCtx.fillStyle = buildCanvasFillStyle(
      maskCtx,
      targetWidth,
      targetHeight,
      params.fill,
    );
    maskCtx.fillRect(0, 0, targetWidth, targetHeight);
    maskCtx.restore();

    targetCtx.drawImage(maskCanvas, 0, 0, targetWidth, targetHeight);
  } finally {
    cleanupCanvasSurface(maskCanvas);
  }
}

function computeStrokesBounds(
  strokes: readonly SignatureStroke[],
  strokeWidthPx: number,
): { minX: number; minY: number; width: number; height: number } {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const stroke of strokes) {
    for (const pt of stroke.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const pad = Math.max(12, strokeWidthPx * 1.9);
  const rawW = Math.max(1, maxX - minX + pad * 2);
  const rawH = Math.max(1, maxY - minY + pad * 2);
  const width = Math.max(32, rawW);
  const height = Math.max(32, rawH);
  const safeMinX = minX - pad - (width - rawW) / 2;
  const safeMinY = minY - pad - (height - rawH) / 2;

  return { minX: safeMinX, minY: safeMinY, width, height };
}

/**
 * Rasterizes a signature watermark (either canvas-drawn strokes or typed signature font)
 * into a crisp transparent PNG Blob ready for Image & Video editors.
 */
export async function rasterizeSignatureWatermark(
  rawSpec: SignatureWatermarkSpec,
  deps: RasterizerDeps = DEFAULT_RASTERIZER_DEPS,
): Promise<RasterizedWatermarkAsset> {
  const spec = parseSignatureWatermarkSpec(rawSpec);
  const style = getSignatureStyleById(spec.styleId);

  if (style.kind === "font") {
    return rasterizeTypographyLines(
      {
        rawText: spec.typedText,
        cssVar: style.cssVar,
        fallbackFamily: style.fallbackFamily,
        fontWeight: style.fontWeight,
        fontStyle: style.fontStyle,
        fill: spec.fill,
        assetName: buildSignatureWatermarkName(spec.styleId, spec.typedText),
      },
      deps,
    );
  }

  const bounds = computeStrokesBounds(spec.strokes, spec.strokeWidthPx);
  const longEdge = Math.max(bounds.width, bounds.height);
  const maxScale = MAX_OUTPUT_EDGE_PX / longEdge;
  const minScale = Math.min(1, maxScale);
  const scale = clamp(
    TARGET_SIGNATURE_LONG_EDGE_PX / longEdge,
    minScale,
    maxScale,
  );
  const outW = Math.max(
    64,
    Math.min(MAX_OUTPUT_EDGE_PX, Math.round(bounds.width * scale)),
  );
  const outH = Math.max(
    48,
    Math.min(MAX_OUTPUT_EDGE_PX, Math.round(bounds.height * scale)),
  );
  const extraPadX = Math.max(0, (outW - bounds.width * scale) / (2 * scale));
  const extraPadY = Math.max(0, (outH - bounds.height * scale) / (2 * scale));

  const outCanvas = deps.createCanvas(outW, outH);
  try {
    const ctx = outCanvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks 2D output tanda tangan tidak tersedia.");
    }
    ctx.clearRect(0, 0, outW, outH);
    renderStyledSignatureOnTarget(
      ctx,
      outW,
      outH,
      {
        strokes: spec.strokes,
        styleId: spec.styleId as SignatureStrokeStyleId,
        strokeWidthPx: spec.strokeWidthPx,
        fill: spec.fill,
        scale,
        offsetX: bounds.minX - extraPadX,
        offsetY: bounds.minY - extraPadY,
      },
      deps.createCanvas,
    );

    const blob = await canvasSurfaceToBlob(outCanvas, "image/png");
    return {
      blob,
      width: outW,
      height: outH,
      name: buildSignatureWatermarkName(spec.styleId),
    };
  } finally {
    cleanupCanvasSurface(outCanvas);
  }
}

