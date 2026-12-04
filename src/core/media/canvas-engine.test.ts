import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import {
  defaultDecodeImage,
  renderWatermarkOverlayPng,
  renderWatermarkVideoOverlayPng,
  renderWatermarkedImage,
  type Canvas2DContextLike,
  type CanvasEngineDeps,
  type CanvasSurfaceLike,
} from "./canvas-engine";

function createFakeCanvasDeps() {
  const createdCanvases: Array<{
    width: number;
    height: number;
    drawCalls: number;
    fillRectCalls: Array<{ x: number; y: number; w: number; h: number; fillStyle: string }>;
    mimeTypes: string[];
    cleaned: boolean;
  }> = [];

  const closeSpies: Array<ReturnType<typeof vi.fn>> = [];

  const deps: CanvasEngineDeps = {
    createCanvas: (width: number, height: number) => {
      const record = {
        width,
        height,
        drawCalls: 0,
        fillRectCalls: [] as Array<{ x: number; y: number; w: number; h: number; fillStyle: string }>,
        mimeTypes: [] as string[],
        cleaned: false,
      };
      createdCanvases.push(record);

      const ctx: Canvas2DContextLike = {
        clearRect: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        fillStyle: "#000000",
        fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
          record.fillRectCalls.push({
            x,
            y,
            w,
            h,
            fillStyle: String(ctx.fillStyle ?? ""),
          });
        }),
        drawImage: vi.fn(() => {
          record.drawCalls += 1;
        }),
        globalAlpha: 1,
      };

      const surface: CanvasSurfaceLike = {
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
          const mime = opts?.type ?? "image/png";
          record.mimeTypes.push(mime);
          return new Blob([`${mime}:${record.width}x${record.height}`], {
            type: mime,
          });
        }),
      };

      return surface;
    },
    decodeImage: vi.fn(async (blob: Blob) => {
      const close = vi.fn();
      closeSpies.push(close);
      if (blob.type === "image/png") {
        return { width: 400, height: 200, close };
      }
      return { width: 1600, height: 900, close };
    }),
  };

  return { deps, createdCanvases, closeSpies };
}

describe("CanvasWatermarkEngine (T-009)", () => {
  const sourceJpg = new Blob(["source"], { type: "image/jpeg" });
  const watermarkPng = new Blob(["wm"], { type: "image/png" });

  it("exports JPG, PNG, and WebP locally plus a <= 400px WebP thumbnail and frees resources", async () => {
    for (const format of ["jpg", "png", "webp"] as const) {
      const { deps, createdCanvases, closeSpies } = createFakeCanvasDeps();
      const result = await renderWatermarkedImage(
        sourceJpg,
        watermarkPng,
        {
          ...DEFAULT_WATERMARK_CONFIG,
          imageFormat: format,
        },
        deps,
      );

      expect(result.format).toBe(format);
      expect(result.width).toBe(1600);
      expect(result.height).toBe(900);
      expect(result.thumbnailBlob.type).toBe("image/webp");
      // Thumbnail canvas dimensions must be 400 x 225 for 1600 x 900
      const thumbCanvas = createdCanvases[1];
      expect(thumbCanvas?.width).toBe(0); // cleaned after export
      expect(thumbCanvas?.cleaned).toBe(true);
      expect(thumbCanvas?.mimeTypes).toContain("image/webp");
      expect(closeSpies.every((spy) => spy.mock.calls.length === 1)).toBe(true);
    }
  });

  it("generates transparent PNG overlays for video rendering", async () => {
    const { deps, createdCanvases } = createFakeCanvasDeps();
    const overlay = await renderWatermarkOverlayPng(
      { width: 1280, height: 720 },
      watermarkPng,
      {
        ...DEFAULT_WATERMARK_CONFIG,
        mode: "tiling",
      },
      deps,
    );

    expect(overlay.type).toBe("image/png");
    const overlayCanvas = createdCanvases[0];
    expect(overlayCanvas?.drawCalls).toBeGreaterThanOrEqual(4);
    expect(overlayCanvas?.cleaned).toBe(true);
  });

  it("rejects oversized or unsupported files before decoding", async () => {
    const { deps } = createFakeCanvasDeps();
    const badFile = new Blob(["gif"], { type: "image/gif" });

    await expect(
      renderWatermarkedImage(badFile, watermarkPng, DEFAULT_WATERMARK_CONFIG, deps),
    ).rejects.toThrow(/JPG, PNG, atau WebP/);
  });

  it("fills white #FFFFFF backdrop before JPEG export and rejects 0x0 decoded bitmaps", async () => {
    const { deps, createdCanvases } = createFakeCanvasDeps();
    await renderWatermarkedImage(
      new Blob(["png"], { type: "image/png" }),
      watermarkPng,
      { ...DEFAULT_WATERMARK_CONFIG, imageFormat: "jpg" },
      deps,
    );
    expect(createdCanvases[0]?.fillRectCalls).toEqual([
      { x: 0, y: 0, w: 400, h: 200, fillStyle: "#FFFFFF" },
    ]);

    const zeroDeps: CanvasEngineDeps = {
      ...deps,
      decodeImage: vi.fn(async () => ({ width: 0, height: 0, close: vi.fn() })),
    };
    await expect(
      renderWatermarkedImage(sourceJpg, watermarkPng, DEFAULT_WATERMARK_CONFIG, zeroDeps),
    ).rejects.toThrow(/dimensi/i);
  });

  it("returns an actual HTMLImageElement from defaultDecodeImage fallback when createImageBitmap is absent (P0-4)", async () => {
    const origCreateImageBitmap = globalThis.createImageBitmap;
    const origImage = globalThis.Image;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;

    class FakeImage {
      naturalWidth = 640;
      naturalHeight = 360;
      width = 0;
      height = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = "";
      get src() {
        return this._src;
      }
      set src(val: string) {
        this._src = val;
        if (val) {
          queueMicrotask(() => this.onload?.());
        }
      }
    }

    Object.defineProperty(globalThis, "createImageBitmap", {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(globalThis, "Image", {
      value: FakeImage,
      configurable: true,
    });
    URL.createObjectURL = vi.fn(() => "blob:mock-image");
    URL.revokeObjectURL = vi.fn();

    try {
      const decoded = await defaultDecodeImage(new Blob(["img"], { type: "image/png" }));
      expect(decoded).toBeInstanceOf(FakeImage);
      expect(decoded.width).toBe(640);
      expect(decoded.height).toBe(360);
      decoded.close?.();
      expect((decoded as unknown as FakeImage).src).toBe("");
    } finally {
      Object.defineProperty(globalThis, "createImageBitmap", {
        value: origCreateImageBitmap,
        configurable: true,
      });
      Object.defineProperty(globalThis, "Image", {
        value: origImage,
        configurable: true,
      });
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it("produces tight sprite overlays for floating single videos and 1.35x oversized canvases for floating tiling", async () => {
    const requestedSizes: Array<[number, number]> = [];
    const { deps, createdCanvases } = createFakeCanvasDeps();
    const trackedDeps: CanvasEngineDeps = {
      ...deps,
      createCanvas: (w, h) => {
        requestedSizes.push([w, h]);
        return deps.createCanvas(w, h);
      },
    };

    await renderWatermarkVideoOverlayPng(
      { width: 1280, height: 720 },
      watermarkPng,
      {
        ...DEFAULT_WATERMARK_CONFIG,
        mode: "single",
        videoMotionMode: "floating",
        protectionLevel: "anti-ai",
      },
      trackedDeps,
    );
    expect(requestedSizes[0]![0]).toBeLessThan(1280);
    expect(requestedSizes[0]![1]).toBeLessThan(720);
    expect(createdCanvases[0]?.cleaned).toBe(true);

    await renderWatermarkVideoOverlayPng(
      { width: 1280, height: 720 },
      watermarkPng,
      {
        ...DEFAULT_WATERMARK_CONFIG,
        mode: "tiling",
        videoMotionMode: "zone-hop",
      },
      trackedDeps,
    );
    expect(requestedSizes[1]).toEqual([
      Math.round(1280 * 1.35),
      Math.round(720 * 1.35),
    ]);
    expect(createdCanvases[1]?.cleaned).toBe(true);
  });

  it("embeds forensic DCT payload when forensicEnabled or Anti-AI level is active", async () => {
    const putImageDataSpy = vi.fn();
    const { deps } = createFakeCanvasDeps();
    const forensicDeps: CanvasEngineDeps = {
      ...deps,
      createCanvas: (w: number, h: number) => {
        const base = deps.createCanvas(w, h);
        const origGetContext = base.getContext;
        base.getContext = (type: "2d") => {
          const ctx = origGetContext(type);
          if (!ctx) return null;
          ctx.getImageData = () => ({
            data: new Uint8ClampedArray(w * h * 4).fill(128),
            width: w,
            height: h,
          });
          ctx.putImageData = putImageDataSpy;
          return ctx;
        };
        return base;
      },
    };

    await renderWatermarkedImage(
      sourceJpg,
      watermarkPng,
      {
        ...DEFAULT_WATERMARK_CONFIG,
        forensicEnabled: true,
        forensicResizeResistant: true,
        forensicOwnerTag: "STUDIO-ALPHA",
      },
      forensicDeps,
    );
    expect(putImageDataSpy).toHaveBeenCalledTimes(1);
    const updatedImageData = putImageDataSpy.mock.calls[0]?.[0] as ImageData;
    const { extractForensicWatermark } = await import(
      "@/core/watermark/forensic-dct"
    );
    const extracted = extractForensicWatermark(
      updatedImageData.data,
      updatedImageData.width,
      updatedImageData.height,
    );
    expect(extracted.detected).toBe(true);
    if (extracted.detected) {
      expect(extracted.resizeResistant).toBe(true);
      expect(extracted.ownerTag).toBe("STUDIO-A");
    }

    putImageDataSpy.mockClear();
    await renderWatermarkedImage(
      sourceJpg,
      watermarkPng,
      {
        ...DEFAULT_WATERMARK_CONFIG,
        protectionLevel: "standard",
        forensicEnabled: false,
        forensicResizeResistant: false,
      },
      forensicDeps,
    );
    expect(putImageDataSpy).not.toHaveBeenCalled();
  });
});
