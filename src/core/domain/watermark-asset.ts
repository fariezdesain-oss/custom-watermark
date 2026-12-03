import { z } from "zod";
import {
  getSignatureStyleById,
  isSignatureFontStyle,
  SIGNATURE_STYLE_IDS,
  TEXT_FONT_IDS,
  type SignatureStyleId,
} from "@/core/watermark/font-catalog";

export type WatermarkSourceKind = "image" | "text" | "signature";

const HEX_6_RE = /^#[0-9A-Fa-f]{6}$/;
const HEX_3_RE = /^#[0-9A-Fa-f]{3}$/;

/**
 * Normalizes a 3-digit or 6-digit hex color string into uppercase `#RRGGBB`, or returns `null`.
 */
export function normalizeHexColor(input: string): string | null {
  const trimmed = input.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (HEX_6_RE.test(withHash)) {
    return withHash.toUpperCase();
  }
  if (HEX_3_RE.test(withHash)) {
    const r = withHash[1];
    const g = withHash[2];
    const b = withHash[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

const hexColorSchema = z
  .string()
  .transform((val, ctx) => {
    const normalized = normalizeHexColor(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Gunakan kode warna hex valid, misalnya #FF5FA8.",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const solidFillSchema = z.object({
  kind: z.literal("solid"),
  color: hexColorSchema,
});

export const gradientFillSchema = z.object({
  kind: z.literal("gradient"),
  startColor: hexColorSchema,
  endColor: hexColorSchema,
  angleDeg: z.number().finite().min(0).max(360).default(135),
});

export const watermarkFillSchema = z.discriminatedUnion("kind", [
  solidFillSchema,
  gradientFillSchema,
]);

export type WatermarkFillConfig = z.infer<typeof watermarkFillSchema>;

export const textWatermarkSpecSchema = z.object({
  text: z
    .string()
    .refine((val) => val.trim().length > 0, {
      message: "Tulis teks watermark terlebih dahulu.",
    })
    .refine((val) => val.trim().length <= 200, {
      message: "Teks watermark maksimal 200 karakter.",
    }),
  fontId: z.enum(TEXT_FONT_IDS).default("studio-bold"),
  fill: watermarkFillSchema,
});

export type TextWatermarkSpec = z.infer<typeof textWatermarkSpecSchema>;

export const signaturePointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  t: z.number().finite().nonnegative(),
});

export type SignaturePoint = z.infer<typeof signaturePointSchema>;

export const signatureStrokeSchema = z.object({
  points: z.array(signaturePointSchema).min(1),
});

export type SignatureStroke = z.infer<typeof signatureStrokeSchema>;

export const signatureWatermarkSpecSchema = z
  .object({
    styleId: z.enum(SIGNATURE_STYLE_IDS).default("original"),
    strokes: z.array(signatureStrokeSchema).default([]),
    strokeWidthPx: z.number().finite().min(1).max(24).default(4),
    typedText: z.string().max(80).default(""),
    fill: watermarkFillSchema,
  })
  .superRefine((val, ctx) => {
    if (isSignatureFontStyle(val.styleId)) {
      if (val.typedText.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["typedText"],
          message: "Isi nama atau inisial tanda tangan terlebih dahulu.",
        });
      }
      return;
    }

    const hasStrokes = val.strokes.some((stroke) => stroke.points.length > 0);
    if (!hasStrokes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["strokes"],
        message: "Buat goresan tanda tangan pada kanvas terlebih dahulu.",
      });
    }
  });

export type SignatureWatermarkSpec = z.infer<
  typeof signatureWatermarkSpecSchema
>;

export const DEFAULT_FILL_SOLID: WatermarkFillConfig = {
  kind: "solid",
  color: "#FFFFFF",
};

export const DEFAULT_TEXT_WATERMARK_SPEC: TextWatermarkSpec = {
  text: "Watermark Studio",
  fontId: "studio-bold",
  fill: { kind: "solid", color: "#FFFFFF" },
};

export const DEFAULT_SIGNATURE_WATERMARK_SPEC: SignatureWatermarkSpec = {
  styleId: "original",
  strokes: [],
  strokeWidthPx: 4,
  typedText: "",
  fill: { kind: "solid", color: "#FFFFFF" },
};

export const SOLID_COLOR_PRESETS: ReadonlyArray<{
  label: string;
  color: string;
}> = [
  { label: "Putih Bersih", color: "#FFFFFF" },
  { label: "Tinta Indigo", color: "#1D1A4A" },
  { label: "Sakura Pink", color: "#FF5FA8" },
  { label: "Periwinkle", color: "#8F8DF7" },
  { label: "Emas Hangat", color: "#F59E0B" },
  { label: "Hitam Pekat", color: "#111111" },
];

export const GRADIENT_PRESETS: ReadonlyArray<{
  label: string;
  startColor: string;
  endColor: string;
  angleDeg: number;
}> = [
  {
    label: "Sakura Lavender",
    startColor: "#FF5FA8",
    endColor: "#8F8DF7",
    angleDeg: 135,
  },
  {
    label: "Senja Emas",
    startColor: "#F59E0B",
    endColor: "#EF4444",
    angleDeg: 135,
  },
  {
    label: "Samudra Cerah",
    startColor: "#06B6D4",
    endColor: "#3B82F6",
    angleDeg: 90,
  },
  {
    label: "Monokrom Perak",
    startColor: "#FFFFFF",
    endColor: "#94A3B8",
    angleDeg: 180,
  },
];

export const GRADIENT_ANGLE_OPTIONS: ReadonlyArray<{
  label: string;
  angleDeg: number;
}> = [
  { label: "Mendatar", angleDeg: 90 },
  { label: "Diagonal", angleDeg: 135 },
  { label: "Menurun", angleDeg: 180 },
  { label: "Diagonal Naik", angleDeg: 45 },
];

export function parseTextWatermarkSpec(input: unknown): TextWatermarkSpec {
  return textWatermarkSpecSchema.parse(input);
}

export function parseSignatureWatermarkSpec(
  input: unknown,
): SignatureWatermarkSpec {
  return signatureWatermarkSpecSchema.parse(input);
}

/**
 * Computes CSS-aligned linear-gradient start and end coordinates across a `width x height` box.
 */
export function computeLinearGradientCoords(
  width: number,
  height: number,
  angleDeg: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const halfLen = (Math.abs(safeW * dx) + Math.abs(safeH * dy)) / 2;
  const cx = safeW / 2;
  const cy = safeH / 2;

  return {
    x0: cx - dx * halfLen,
    y0: cy - dy * halfLen,
    x1: cx + dx * halfLen,
    y1: cy + dy * halfLen,
  };
}

export function formatFillCss(fill: WatermarkFillConfig): string {
  if (fill.kind === "solid") {
    return fill.color;
  }
  return `linear-gradient(${fill.angleDeg}deg, ${fill.startColor}, ${fill.endColor})`;
}

export function buildTextWatermarkName(text: string): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  const snippet =
    singleLine.length > 36 ? `${singleLine.slice(0, 36)}...` : singleLine;
  return `Tulisan: ${snippet || "Custom"}`;
}

export function buildSignatureWatermarkName(
  styleId: SignatureStyleId,
  typedText?: string,
): string {
  const style = getSignatureStyleById(styleId);
  if (style.kind === "font" && typedText?.trim()) {
    const clean = typedText.trim().slice(0, 28);
    return `Tanda Tangan: ${clean}`;
  }
  return `Tanda Tangan (${style.label})`;
}

