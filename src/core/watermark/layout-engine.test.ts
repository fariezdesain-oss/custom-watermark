import { describe, expect, it } from "vitest";
import {
  DEFAULT_WATERMARK_CONFIG,
  parseWatermarkConfig,
  validateSourceImageFile,
  validateWatermarkImageFile,
} from "@/core/domain/watermark-config";
import { MAX_IMAGE_UPLOAD_BYTES, MAX_PRESET_FILE_BYTES } from "@/core/constants";
import {
  computePlacements,
  computeResizeScalePercent,
  computeWatermarkDrawSize,
  pointerDeltaToNormalizedPos,
} from "./layout-engine";

describe("WatermarkConfig & validation (T-009)", () => {
  it("parses valid defaults and clamps invalid ranges with Zod", () => {
    const parsed = parseWatermarkConfig({
      mode: "tiling",
      scalePercent: 35,
      opacity: 60,
      rotationDeg: -45,
      tileSpacingPercent: 20,
    });

    expect(parsed.mode).toBe("tiling");
    expect(parsed.scalePercent).toBe(35);
    expect(() => parseWatermarkConfig({ scalePercent: 2 })).toThrow();
    expect(() => parseWatermarkConfig({ opacity: 120 })).toThrow();
    expect(() => parseWatermarkConfig({ marginPercent: 25 })).toThrow();
  });

  it("validates image size limits (100 MB source, 10 MB watermark) and MIME types", () => {
    expect(
      validateSourceImageFile({
        type: "image/png",
        size: MAX_IMAGE_UPLOAD_BYTES,
      }).valid,
    ).toBe(true);
    expect(
      validateSourceImageFile({
        type: "image/png",
        size: MAX_IMAGE_UPLOAD_BYTES + 1,
      }).valid,
    ).toBe(false);
    expect(
      validateSourceImageFile({ type: "image/gif", size: 1024 }).valid,
    ).toBe(false);

    expect(
      validateWatermarkImageFile({
        type: "image/webp",
        size: MAX_PRESET_FILE_BYTES,
      }).valid,
    ).toBe(true);
    expect(
      validateWatermarkImageFile({
        type: "image/png",
        size: MAX_PRESET_FILE_BYTES + 1,
      }).valid,
    ).toBe(false);
  });
});

describe("WatermarkLayoutEngine (T-009)", () => {
  const media = { width: 1920, height: 1080 };
  const watermark = { width: 400, height: 200 };

  it("preserves watermark aspect ratio on computeWatermarkDrawSize", () => {
    const draw = computeWatermarkDrawSize(media, watermark, 25);
    expect(draw.width).toBeCloseTo(480);
    expect(draw.height).toBeCloseTo(240);
  });

  it("places Single mode accurately across presets with margin and custom coordinates", () => {
    const topLeft = computePlacements(media, watermark, {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "single",
      positionPreset: "top-left",
      scalePercent: 20,
      marginPercent: 5,
    })[0];
    expect(topLeft).toBeDefined();
    // width = 384, height = 192, marginX = 96, marginY = 54 => centerX = 288, centerY = 150
    expect(topLeft?.width).toBeCloseTo(384);
    expect(topLeft?.height).toBeCloseTo(192);
    expect(topLeft?.centerX).toBeCloseTo(288);
    expect(topLeft?.centerY).toBeCloseTo(150);

    const center = computePlacements(media, watermark, {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "single",
      positionPreset: "center",
    })[0];
    expect(center).toBeDefined();
    expect(center?.centerX).toBeCloseTo(960);
    expect(center?.centerY).toBeCloseTo(540);

    const custom = computePlacements(media, watermark, {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "single",
      positionPreset: "custom",
      xRatio: 0.25,
      yRatio: 0.75,
      rotationDeg: -45,
      opacity: 50,
    })[0];
    expect(custom).toBeDefined();
    expect(custom?.centerX).toBeCloseTo(480);
    expect(custom?.centerY).toBeCloseTo(810);
    expect(custom?.rotationRad).toBeCloseTo(-Math.PI / 4);
    expect(custom?.alpha).toBeCloseTo(0.5);
  });

  it("generates staggered full-coverage placements in Tiling mode", () => {
    const placements = computePlacements(media, watermark, {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "tiling",
      scalePercent: 20,
      tileSpacingPercent: 25,
    });

    expect(placements.length).toBeGreaterThanOrEqual(6);
    const first = placements[0];
    expect(first).toBeDefined();
    expect(
      placements.every((p) => p.width === first?.width && p.alpha === 0.78),
    ).toBe(true);

    const maxPlacements = computePlacements(media, watermark, {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "tiling",
      scalePercent: 20,
      tileSpacingPercent: 25,
      protectionLevel: "max",
    });
    expect(maxPlacements.length).toBeGreaterThanOrEqual(placements.length * 2);
  });

  it("clamps pointer drag and resize scale calculations safely", () => {
    const rect = { left: 100, top: 50, width: 800, height: 400 };
    expect(pointerDeltaToNormalizedPos(rect, { x: 500, y: 250 })).toEqual({
      xRatio: 0.5,
      yRatio: 0.5,
    });
    expect(pointerDeltaToNormalizedPos(rect, { x: -50, y: 900 })).toEqual({
      xRatio: 0,
      yRatio: 1,
    });

    const scale = computeResizeScalePercent(
      rect,
      { x: 500, y: 250 },
      { x: 600, y: 250 },
    );
    expect(scale).toBe(25);
  });

  it("never inverts left/right presets when watermark + margin exceeds half width and supports rotated/vertical resize", () => {
    const leftBig = computePlacements(media, watermark, {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "single",
      positionPreset: "top-left",
      scalePercent: 95,
      marginPercent: 15,
    })[0];
    const rightBig = computePlacements(media, watermark, {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "single",
      positionPreset: "top-right",
      scalePercent: 95,
      marginPercent: 15,
    })[0];
    expect(leftBig!.centerX).toBeLessThanOrEqual(rightBig!.centerX);

    const rotatedScale = computeResizeScalePercent(
      { left: 0, top: 0, width: 1000, height: 1000 },
      { x: 500, y: 500 },
      { x: 500, y: 700 },
      { rotationDeg: 90, watermarkAspectRatio: 0.5 },
    );
    expect(rotatedScale).toBe(40);
  });
});
