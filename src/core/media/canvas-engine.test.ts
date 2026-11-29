import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain";
import { MAX_IMAGE_SOURCE_BYTES, MAX_WATERMARK_PRESET_BYTES } from "@/shared/constants";
import {
  computeThumbnailDimensions,
  generateThumbnailWebP,
  renderWatermarkedImage,
  validateSourceImageFile,
  validateWatermarkFile,
  type CanvasRuntimeAdapter,
} from "./canvas-engine";

describe("CanvasWatermarkEngine (T-011)", () => {
  it("validates source image <= 100 MB, watermark <= 10 MB, and allowed MIME types", () => {
    expect(
      validateSourceImageFile({ type: "image/jpeg", size: 5_000_000, name: "foto.jpg" })
    ).toEqual({ ok: true, mimeType: "image/jpeg" });

    const tooBigImage = validateSourceImageFile({
      type: "image/png",
      size: MAX_IMAGE_SOURCE_BYTES + 1,
      name: "huge.png",
    });
    expect(tooBigImage.ok).toBe(false);
    if (!tooBigImage.ok) {
      expect(tooBigImage.message).toContain("100 MB");
    }

    const badMime = validateSourceImageFile({
      type: "image/svg+xml",
      size: 2048,
      name: "vector.svg",
    });
    expect(badMime.ok).toBe(false);

    const tooBigWm = validateWatermarkFile({
      type: "image/png",
      size: MAX_WATERMARK_PRESET_BYTES + 1,
      name: "logo.png",
    });
    expect(tooBigWm.ok).toBe(false);
    if (!tooBigWm.ok) {
      expect(tooBigWm.message).toContain("10 MB");
    }
  });

  it("computes thumbnail dimensions capped at <= 400px longest side", () => {
    expect(computeThumbnailDimensions(1600, 800, 400)).toEqual({
      width: 400,
      height: 200,
    });
    expect(computeThumbnailDimensions(600, 1200, 400)).toEqual({
      width: 200,
      height: 400,
    });
    expect(computeThumbnailDimensions(250, 150, 400)).toEqual({
      width: 250,
      height: 150,
    });
  });

  it("renders watermarked image via placements and cleans up canvas & bitmap memory", async () => {
    const closeSpy = vi.fn();
    const saveSpy = vi.fn();
    const restoreSpy = vi.fn();
    const translateSpy = vi.fn();
    const rotateSpy = vi.fn();
    const drawImageSpy = vi.fn();
    const fillRectSpy = vi.fn();

    const fakeCtx = {
      save: saveSpy,
      restore: restoreSpy,
      translate: translateSpy,
      rotate: rotateSpy,
      drawImage: drawImageSpy,
      fillRect: fillRectSpy,
      globalAlpha: 1,
      fillStyle: "",
    };

    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => fakeCtx,
      toBlob: (cb: (b: Blob | null) => void, type: string) =>
        cb(new Blob(["rendered"], { type })),
    };

    const adapter: CanvasRuntimeAdapter = {
      decodeImage: vi.fn(async () => ({
        width: 1000,
        height: 500,
        source: {} as CanvasImageSource,
        release: closeSpy,
      })),
      createCanvas: () => fakeCanvas as unknown as HTMLCanvasElement,
    };

    const result = await renderWatermarkedImage(
      {
        sourceFile: new Blob(["src"], { type: "image/png" }),
        watermarkFile: new Blob(["wm"], { type: "image/png" }),
        config: {
          ...DEFAULT_WATERMARK_CONFIG,
          positionPreset: "center",
          rotationDeg: 45,
          opacity: 50,
        },
        outputFormat: "jpg",
        quality: 0.85,
      },
      adapter
    );

    expect(result.mimeType).toBe("image/jpeg");
    expect(result.width).toBe(1000);
    expect(result.height).toBe(500);
    expect(fillRectSpy).toHaveBeenCalledWith(0, 0, 1000, 500);
    expect(translateSpy).toHaveBeenCalledWith(500, 250);
    expect(rotateSpy).toHaveBeenCalled();
    expect(drawImageSpy).toHaveBeenCalledTimes(2);
    // Cleanup checks: bitmap release called for both images, canvas reset to 0x0
    expect(closeSpy).toHaveBeenCalledTimes(2);
    expect(fakeCanvas.width).toBe(0);
    expect(fakeCanvas.height).toBe(0);
  });

  it("generates WebP thumbnail <= 400px and releases memory", async () => {
    const closeSpy = vi.fn();
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage: vi.fn(),
      }),
      toBlob: (cb: (b: Blob | null) => void, type: string) =>
        cb(new Blob(["thumb"], { type })),
    };

    const adapter: CanvasRuntimeAdapter = {
      decodeImage: vi.fn(async () => ({
        width: 1920,
        height: 1080,
        source: {} as CanvasImageSource,
        release: closeSpy,
      })),
      createCanvas: () => fakeCanvas as unknown as HTMLCanvasElement,
    };

    const thumb = await generateThumbnailWebP(
      new Blob(["img"], { type: "image/jpeg" }),
      400,
      adapter
    );

    expect(thumb.width).toBe(400);
    expect(thumb.height).toBe(225);
    expect(thumb.blob.type).toBe("image/webp");
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(fakeCanvas.width).toBe(0);
    expect(fakeCanvas.height).toBe(0);
  });
});

