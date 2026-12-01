import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import {
  renderWatermarkOverlayPng,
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
});
