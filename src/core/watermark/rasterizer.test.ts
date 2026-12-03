import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SIGNATURE_WATERMARK_SPEC,
  DEFAULT_TEXT_WATERMARK_SPEC,
} from "@/core/domain/watermark-asset";
import {
  DEFAULT_WATERMARK_CONFIG,
  validateWatermarkImageFile,
} from "@/core/domain/watermark-config";
import {
  renderWatermarkedImage,
  renderWatermarkOverlayPng,
  type Canvas2DContextLike,
  type CanvasEngineDeps,
  type CanvasSurfaceLike,
} from "@/core/media/canvas-engine";
import {
  rasterizeSignatureWatermark,
  rasterizeTextWatermark,
  type RasterizerCanvas2DLike,
  type RasterizerDeps,
  type RasterizerSurfaceLike,
} from "./rasterizer";

function createFakeRasterizerDeps() {
  const canvases: Array<{
    width: number;
    height: number;
    cleaned: boolean;
    fillTextCalls: Array<{ text: string; x: number; y: number }>;
    fillRectCalls: number;
    arcCalls: number;
    lineToCalls: number;
    gradientStops: Array<{ offset: number; color: string }>;
    compositeOps: string[];
    fontsUsed: string[];
  }> = [];

  const ensureFontLoaded = vi.fn(async () => undefined);
  const resolveFontFamily = vi.fn((cssVar: string, fallback: string) => {
    return `Resolved(${cssVar}), ${fallback}`;
  });

  const deps: RasterizerDeps = {
    resolveFontFamily,
    ensureFontLoaded,
    createCanvas: (width: number, height: number): RasterizerSurfaceLike => {
      const record = {
        width,
        height,
        cleaned: false,
        fillTextCalls: [] as Array<{ text: string; x: number; y: number }>,
        fillRectCalls: 0,
        arcCalls: 0,
        lineToCalls: 0,
        gradientStops: [] as Array<{ offset: number; color: string }>,
        compositeOps: [] as string[],
        fontsUsed: [] as string[],
      };
      canvases.push(record);

      let currentFont = "16px sans-serif";
      let currentComposite = "source-over";

      const ctx: RasterizerCanvas2DLike = {
        clearRect: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(() => {
          record.lineToCalls += 1;
        }),
        quadraticCurveTo: vi.fn(),
        closePath: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        arc: vi.fn(() => {
          record.arcCalls += 1;
        }),
        fillRect: vi.fn(() => {
          record.fillRectCalls += 1;
        }),
        fillText: vi.fn((text: string, x: number, y: number) => {
          record.fillTextCalls.push({ text, x, y });
          record.fontsUsed.push(currentFont);
        }),
        measureText: vi.fn((text: string) => ({
          width: Math.max(20, text.length * 64),
          actualBoundingBoxLeft: 6,
          actualBoundingBoxRight: Math.max(24, text.length * 66),
          actualBoundingBoxAscent: 96,
          actualBoundingBoxDescent: 28,
        })),
        createLinearGradient: vi.fn(() => ({
          addColorStop: vi.fn((offset: number, color: string) => {
            record.gradientStops.push({ offset, color });
          }),
        })),
        drawImage: vi.fn(),
        get font() {
          return currentFont;
        },
        set font(val: string) {
          currentFont = val;
        },
        fillStyle: "#000000",
        strokeStyle: "#000000",
        lineWidth: 1,
        lineCap: "round",
        lineJoin: "round",
        textBaseline: "alphabetic",
        textAlign: "left",
        get globalCompositeOperation() {
          return currentComposite;
        },
        set globalCompositeOperation(val: string) {
          currentComposite = val;
          record.compositeOps.push(val);
        },
      };

      return {
        get width() {
          return record.width;
        },
        set width(val: number) {
          record.width = val;
          if (val === 0) record.cleaned = true;
        },
        get height() {
          return record.height;
        },
        set height(val: number) {
          record.height = val;
        },
        getContext: () => ctx,
        convertToBlob: vi.fn(async (opts?: { type?: string }) => {
          return new Blob([`png:${record.width}x${record.height}`], {
            type: opts?.type ?? "image/png",
          });
        }),
      };
    },
  };

  return { deps, canvases, ensureFontLoaded, resolveFontFamily };
}

describe("Client-side watermark rasterizer (Task 2)", () => {
  it("rasterizes multi-line text with awaited webfont loading and cleans up canvases", async () => {
    const { deps, canvases, ensureFontLoaded } = createFakeRasterizerDeps();

    const asset = await rasterizeTextWatermark(
      {
        ...DEFAULT_TEXT_WATERMARK_SPEC,
        text: "Kira Studio\nOfficial",
        fontId: "editorial-italic",
        fill: { kind: "solid", color: "#FFFFFF" },
      },
      deps,
    );

    expect(ensureFontLoaded).toHaveBeenCalledTimes(1);
    expect(asset.blob.type).toBe("image/png");
    expect(asset.width).toBeGreaterThanOrEqual(64);
    expect(asset.height).toBeGreaterThanOrEqual(32);
    expect(asset.name).toBe("Tulisan: Kira Studio Official");

    const drawCanvas = canvases[canvases.length - 1];
    expect(drawCanvas?.fillTextCalls.map((c) => c.text)).toEqual([
      "Kira Studio",
      "Official",
    ]);
    expect(drawCanvas?.fontsUsed[0]).toContain("italic 700");
    expect(canvases.every((c) => c.cleaned)).toBe(true);
  });

  it("applies directional linear gradient when text fill is gradient", async () => {
    const { deps, canvases } = createFakeRasterizerDeps();

    await rasterizeTextWatermark(
      {
        ...DEFAULT_TEXT_WATERMARK_SPEC,
        text: "Sakura",
        fill: {
          kind: "gradient",
          startColor: "#FF5FA8",
          endColor: "#8F8DF7",
          angleDeg: 135,
        },
      },
      deps,
    );

    const drawCanvas = canvases[canvases.length - 1];
    expect(drawCanvas?.gradientStops).toEqual([
      { offset: 0, color: "#FF5FA8" },
      { offset: 1, color: "#8F8DF7" },
    ]);
  });

  it("rasterizes original signature strokes faithfully and uses source-in gradient mask", async () => {
    const { deps, canvases } = createFakeRasterizerDeps();

    const asset = await rasterizeSignatureWatermark(
      {
        ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
        styleId: "original",
        strokes: [
          {
            points: [
              { x: 40, y: 80, t: 0 },
              { x: 120, y: 60, t: 25 },
              { x: 240, y: 120, t: 60 },
            ],
          },
        ],
        fill: {
          kind: "gradient",
          startColor: "#FF5FA8",
          endColor: "#8F8DF7",
          angleDeg: 90,
        },
      },
      deps,
    );

    expect(asset.blob.type).toBe("image/png");
    expect(asset.name).toBe("Tanda Tangan (Asli (Apa Adanya))");
    expect(canvases.some((c) => c.lineToCalls > 0)).toBe(true);
    expect(canvases.some((c) => c.compositeOps.includes("source-in"))).toBe(
      true,
    );
    expect(
      canvases.some(
        (c) =>
          c.gradientStops.length === 2 &&
          c.gradientStops[0]?.color === "#FF5FA8",
      ),
    ).toBe(true);
    expect(canvases.every((c) => c.cleaned)).toBe(true);
  });

  it("adapts signature geometry for calligraphy style and supports typed signature fonts", async () => {
    const calligraphyDeps = createFakeRasterizerDeps();
    await rasterizeSignatureWatermark(
      {
        ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
        styleId: "calligraphy",
        strokes: [
          {
            points: [
              { x: 20, y: 100, t: 0 },
              { x: 110, y: 40, t: 20 },
              { x: 220, y: 110, t: 80 },
            ],
          },
        ],
        fill: { kind: "solid", color: "#1D1A4A" },
      },
      calligraphyDeps.deps,
    );
    expect(calligraphyDeps.canvases.some((c) => c.arcCalls > 0)).toBe(true);

    const finelinerDeps = createFakeRasterizerDeps();
    const finelinerAsset = await rasterizeSignatureWatermark(
      {
        ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
        styleId: "fineliner",
        strokes: [
          {
            points: [
              { x: 20, y: 100, t: 0 },
              { x: 110, y: 40, t: 20 },
              { x: 220, y: 110, t: 80 },
            ],
          },
        ],
        fill: { kind: "solid", color: "#1D1A4A" },
      },
      finelinerDeps.deps,
    );
    expect(finelinerAsset.width).toBeGreaterThan(0);
    expect(finelinerDeps.canvases.some((c) => c.lineToCalls > 0)).toBe(true);

    const fontSigDeps = createFakeRasterizerDeps();
    const fontAsset = await rasterizeSignatureWatermark(
      {
        ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
        styleId: "font-great-vibes",
        typedText: "Rei Takahashi",
        fill: { kind: "solid", color: "#FFFFFF" },
      },
      fontSigDeps.deps,
    );
    expect(fontAsset.name).toBe("Tanda Tangan: Rei Takahashi");
    expect(
      fontSigDeps.canvases.some((c) =>
        c.fillTextCalls.some((call) => call.text === "Rei Takahashi"),
      ),
    ).toBe(true);
  });

  it("rejects empty text or empty signature strokes before creating output", async () => {
    const { deps } = createFakeRasterizerDeps();

    await expect(
      rasterizeTextWatermark(
        { ...DEFAULT_TEXT_WATERMARK_SPEC, text: "   " },
        deps,
      ),
    ).rejects.toThrow(/Tulis teks watermark/);

    await expect(
      rasterizeSignatureWatermark(
        { ...DEFAULT_SIGNATURE_WATERMARK_SPEC, styleId: "original", strokes: [] },
        deps,
      ),
    ).rejects.toThrow(/goresan tanda tangan/);
  });

  it("scales long 200-char single-line text proportionally inside max output width without font clipping", async () => {
    const { deps, canvases } = createFakeRasterizerDeps();
    const longText = "W".repeat(200);

    const asset = await rasterizeTextWatermark(
      {
        ...DEFAULT_TEXT_WATERMARK_SPEC,
        text: longText,
      },
      deps,
    );

    expect(asset.width).toBeLessThanOrEqual(2048);
    const drawCanvas = canvases[canvases.length - 1];
    const usedFont = drawCanvas?.fontsUsed[0] ?? "";
    const pxMatch = usedFont.match(/(\d+)px/);
    const usedPx = Number(pxMatch?.[1] ?? 0);
    expect(usedPx).toBeGreaterThanOrEqual(8);
    expect((usedPx / 120) * (200 * 66 + 6)).toBeLessThanOrEqual(asset.width);
    const call = drawCanvas?.fillTextCalls[0];
    expect(call?.x).toBeGreaterThanOrEqual(0);
  });

  it("integrates generated text and signature PNG blobs directly into image and video export engines", async () => {
    const { deps } = createFakeRasterizerDeps();
    const textAsset = await rasterizeTextWatermark(
      {
        ...DEFAULT_TEXT_WATERMARK_SPEC,
        text: "Studio Kira",
      },
      deps,
    );
    const sigAsset = await rasterizeSignatureWatermark(
      {
        ...DEFAULT_SIGNATURE_WATERMARK_SPEC,
        styleId: "calligraphy",
        strokes: [
          {
            points: [
              { x: 10, y: 20, t: 0 },
              { x: 120, y: 80, t: 30 },
            ],
          },
        ],
      },
      deps,
    );

    expect(validateWatermarkImageFile(textAsset.blob).valid).toBe(true);
    expect(validateWatermarkImageFile(sigAsset.blob).valid).toBe(true);

    const engineDeps: CanvasEngineDeps = {
      createCanvas: (width: number, height: number): CanvasSurfaceLike => {
        const ctx: Canvas2DContextLike = {
          clearRect: vi.fn(),
          save: vi.fn(),
          restore: vi.fn(),
          translate: vi.fn(),
          rotate: vi.fn(),
          drawImage: vi.fn(),
          globalAlpha: 1,
        };
        const state = { width, height };
        return {
          get width() {
            return state.width;
          },
          set width(v: number) {
            state.width = v;
          },
          get height() {
            return state.height;
          },
          set height(v: number) {
            state.height = v;
          },
          getContext: () => ctx,
          convertToBlob: async (opts) =>
            new Blob(["out"], { type: opts?.type ?? "image/png" }),
        };
      },
      decodeImage: async (blob) =>
        blob.type === "image/png"
          ? { width: textAsset.width, height: textAsset.height, close: vi.fn() }
          : { width: 1920, height: 1080, close: vi.fn() },
    };

    const imgResult = await renderWatermarkedImage(
      new Blob(["src"], { type: "image/jpeg" }),
      textAsset.blob,
      DEFAULT_WATERMARK_CONFIG,
      engineDeps,
    );
    expect(imgResult.outputBlob.type).toBe("image/png");

    const videoOverlay = await renderWatermarkOverlayPng(
      { width: 1280, height: 720 },
      sigAsset.blob,
      DEFAULT_WATERMARK_CONFIG,
      engineDeps,
    );
    expect(videoOverlay.type).toBe("image/png");
  });

  it("prevents negative drawX on ultra-wide text, strips outer blank lines symmetrically, and scales calligraphy speed consistently", async () => {
    const { deps, canvases } = createFakeRasterizerDeps();
    const wideText = "M".repeat(200);
    // Simulate wide display glyphs (~180px per char at 120px baseSize => 36000px > 2048 * 15)
    const ultraWideDeps: RasterizerDeps = {
      ...deps,
      createCanvas: (w, h) => {
        const surf = deps.createCanvas(w, h);
        const origGetCtx = surf.getContext.bind(surf);
        surf.getContext = (type) => {
          const c = origGetCtx(type);
          if (c) {
            c.measureText = (txt: string) => ({
              width: txt.length * 180,
              actualBoundingBoxLeft: 0,
              actualBoundingBoxRight: txt.length * 180,
              actualBoundingBoxAscent: 96,
              actualBoundingBoxDescent: 28,
            });
          }
          return c;
        };
        return surf;
      },
    };

    const wideAsset = await rasterizeTextWatermark(
      { ...DEFAULT_TEXT_WATERMARK_SPEC, text: wideText },
      ultraWideDeps,
    );
    expect(wideAsset.width).toBeLessThanOrEqual(2048);
    const wideCanvas = canvases[canvases.length - 1];
    expect(wideCanvas?.fillTextCalls[0]?.x).toBeGreaterThanOrEqual(0);

    await rasterizeTextWatermark(
      { ...DEFAULT_TEXT_WATERMARK_SPEC, text: "\n\nBaris Satu\n\nBaris Dua\n\n" },
      deps,
    );
    const multiCanvas = canvases[canvases.length - 1];
    expect(multiCanvas?.fillTextCalls.map((c) => c.text)).toEqual([
      "Baris Satu",
      "",
      "Baris Dua",
    ]);

    const padPreviewArcs: number[] = [];
    const exportArcs: number[] = [];
    const makeSpyCtx = (sink: number[]): RasterizerCanvas2DLike => ({
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn((_x, _y, r) => {
        sink.push(r);
      }),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 50 })),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      drawImage: vi.fn(),
      font: "",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      lineCap: "round",
      lineJoin: "round",
      textBaseline: "alphabetic",
      textAlign: "left",
      globalCompositeOperation: "source-over",
    });

    const { drawSignatureStrokesOnContext } = await import("./rasterizer");
    const sampleStrokes = [
      {
        points: [
          { x: 10, y: 10, t: 0 },
          { x: 40, y: 12, t: 20 },
        ],
      },
    ];
    drawSignatureStrokesOnContext(makeSpyCtx(padPreviewArcs), sampleStrokes, "calligraphy", 4, 1);
    drawSignatureStrokesOnContext(makeSpyCtx(exportArcs), sampleStrokes, "calligraphy", 4, 10);

    const padAvgR = padPreviewArcs.reduce((a, b) => a + b, 0) / Math.max(1, padPreviewArcs.length);
    const expAvgR = exportArcs.reduce((a, b) => a + b, 0) / Math.max(1, exportArcs.length);
    expect(expAvgR / padAvgR).toBeCloseTo(10, 0);
  });
});

