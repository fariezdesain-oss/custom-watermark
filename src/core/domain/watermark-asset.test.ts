import { describe, expect, it } from "vitest";
import {
  buildSignatureWatermarkName,
  buildTextWatermarkName,
  computeLinearGradientCoords,
  DEFAULT_SIGNATURE_WATERMARK_SPEC,
  DEFAULT_TEXT_WATERMARK_SPEC,
  normalizeHexColor,
  parseSignatureWatermarkSpec,
  parseTextWatermarkSpec,
} from "./watermark-asset";
import {
  getSignatureStyleById,
  getTextFontById,
  SIGNATURE_STYLE_OPTIONS,
  TEXT_FONT_OPTIONS,
} from "@/core/watermark/font-catalog";

describe("watermark-asset domain & font catalog (Task 1)", () => {
  it("normalizes 3-digit and 6-digit hex colors and rejects invalid values", () => {
    expect(normalizeHexColor("#ff5fa8")).toBe("#FF5FA8");
    expect(normalizeHexColor(" 1d1a4a ")).toBe("#1D1A4A");
    expect(normalizeHexColor("#abc")).toBe("#AABBCC");
    expect(normalizeHexColor("not-a-color")).toBeNull();
    expect(normalizeHexColor("#12345")).toBeNull();
  });

  it("validates TextWatermarkSpec and rejects empty or oversized text", () => {
    const valid = parseTextWatermarkSpec({
      ...DEFAULT_TEXT_WATERMARK_SPEC,
      text: "  © Studio Kira\n2026  ",
      fontId: "editorial-serif",
      fill: {
        kind: "gradient",
        startColor: "#ff5fa8",
        endColor: "#8f8df7",
        angleDeg: 135,
      },
    });

    expect(valid.fontId).toBe("editorial-serif");
    expect(valid.fill).toEqual({
      kind: "gradient",
      startColor: "#FF5FA8",
      endColor: "#8F8DF7",
      angleDeg: 135,
    });
    expect(buildTextWatermarkName(valid.text)).toContain("Tulisan:");

    expect(() =>
      parseTextWatermarkSpec({
        ...DEFAULT_TEXT_WATERMARK_SPEC,
        text: "   \n  ",
      }),
    ).toThrow(/Tulis teks watermark/);

    expect(() =>
      parseTextWatermarkSpec({
        ...DEFAULT_TEXT_WATERMARK_SPEC,
        text: "a".repeat(201),
      }),
    ).toThrow(/200 karakter/);
  });

  it("validates SignatureWatermarkSpec for stroke styles vs typed signature font styles", () => {
    expect(() =>
      parseSignatureWatermarkSpec({
        ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
        styleId: "original",
        strokes: [],
      }),
    ).toThrow(/goresan tanda tangan/i);

    const strokeValid = parseSignatureWatermarkSpec({
      ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
      styleId: "calligraphy",
      strokes: [{ points: [{ x: 10, y: 20, t: 0 }, { x: 80, y: 45, t: 32 }] }],
      fill: { kind: "solid", color: "#1d1a4a" },
    });
    expect(strokeValid.styleId).toBe("calligraphy");
    expect(buildSignatureWatermarkName("calligraphy")).toContain("Tanda Tangan");

    expect(() =>
      parseSignatureWatermarkSpec({
        ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
        styleId: "font-great-vibes",
        typedText: "   ",
      }),
    ).toThrow(/nama atau inisial/i);

    const fontValid = parseSignatureWatermarkSpec({
      ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
      styleId: "font-great-vibes",
      typedText: "A. Pratama",
    });
    expect(fontValid.typedText).toBe("A. Pratama");
  });

  it("computes CSS-consistent linear gradient vector coordinates for 0, 90, 135, and 180 deg", () => {
    const right = computeLinearGradientCoords(200, 100, 90);
    expect(right.x0).toBeCloseTo(0, 4);
    expect(right.y0).toBeCloseTo(50, 4);
    expect(right.x1).toBeCloseTo(200, 4);
    expect(right.y1).toBeCloseTo(50, 4);

    const down = computeLinearGradientCoords(200, 100, 180);
    expect(down.x0).toBeCloseTo(100, 4);
    expect(down.y0).toBeCloseTo(0, 4);
    expect(down.x1).toBeCloseTo(100, 4);
    expect(down.y1).toBeCloseTo(100, 4);

    const diag = computeLinearGradientCoords(100, 100, 135);
    expect(diag.x0).toBeLessThan(diag.x1);
    expect(diag.y0).toBeLessThan(diag.y1);
  });

  it("exposes curated 30 text fonts & 30 signature font styles plus 6 stroke styles", () => {
    expect(TEXT_FONT_OPTIONS.length).toBe(30);
    const strokeStyles = SIGNATURE_STYLE_OPTIONS.filter(
      (s) => s.kind === "stroke",
    );
    const fontStyles = SIGNATURE_STYLE_OPTIONS.filter((s) => s.kind === "font");
    expect(strokeStyles.length).toBe(6);
    expect(fontStyles.length).toBe(30);
    expect(strokeStyles.some((s) => s.id === "original")).toBe(true);
    expect(strokeStyles.some((s) => s.id === "fineliner")).toBe(true);
    expect(getTextFontById("studio-bold").cssVar).toBe("--font-display");
    expect(getSignatureStyleById("original").kind).toBe("stroke");
  });
});

