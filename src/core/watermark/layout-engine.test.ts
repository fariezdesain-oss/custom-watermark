import { describe, expect, it } from "vitest";
import { DEFAULT_WATERMARK_CONFIG, type WatermarkConfig } from "@/core/domain";
import {
  computePlacements,
  pointerDeltaToNormalizedPos,
  resizeDeltaToScalePercent,
} from "./layout-engine";

function makeConfig(overrides: Partial<WatermarkConfig> = {}): WatermarkConfig {
  return {
    ...DEFAULT_WATERMARK_CONFIG,
    ...overrides,
  };
}

describe("WatermarkLayoutEngine (T-010)", () => {
  const media = { width: 1000, height: 500 };
  const watermark = { width: 400, height: 200 }; // 2:1 aspect ratio

  it("preserves watermark aspect ratio and computes 5 position presets with margin", () => {
    // scalePercent = 20% of media width (1000) => wmWidth = 200, wmHeight = 100
    // marginPercent = 10% of min(1000, 500) = 50px
    const topLeft = computePlacements(
      media,
      watermark,
      makeConfig({ positionPreset: "top-left", scalePercent: 20, marginPercent: 10 })
    );
    expect(topLeft).toHaveLength(1);
    expect(topLeft[0]).toMatchObject({
      x: 50,
      y: 50,
      width: 200,
      height: 100,
      centerX: 150,
      centerY: 100,
    });

    const topRight = computePlacements(
      media,
      watermark,
      makeConfig({ positionPreset: "top-right", scalePercent: 20, marginPercent: 10 })
    );
    expect(topRight[0]).toMatchObject({
      x: 750,
      y: 50,
      width: 200,
      height: 100,
    });

    const bottomLeft = computePlacements(
      media,
      watermark,
      makeConfig({ positionPreset: "bottom-left", scalePercent: 20, marginPercent: 10 })
    );
    expect(bottomLeft[0]).toMatchObject({
      x: 50,
      y: 350,
      width: 200,
      height: 100,
    });

    const bottomRight = computePlacements(
      media,
      watermark,
      makeConfig({ positionPreset: "bottom-right", scalePercent: 20, marginPercent: 10 })
    );
    expect(bottomRight[0]).toMatchObject({
      x: 750,
      y: 350,
      width: 200,
      height: 100,
    });

    const center = computePlacements(
      media,
      watermark,
      makeConfig({ positionPreset: "center", scalePercent: 20, marginPercent: 10 })
    );
    expect(center[0]).toMatchObject({
      centerX: 500,
      centerY: 250,
      x: 400,
      y: 200,
    });
  });

  it("supports custom normalized coordinates (0..1), opacity, and rotation (-180..180)", () => {
    const placements = computePlacements(
      media,
      watermark,
      makeConfig({
        positionPreset: "custom",
        xRatio: 0.25,
        yRatio: 0.6,
        scalePercent: 30,
        opacity: 40,
        rotationDeg: -45,
      })
    );

    expect(placements).toHaveLength(1);
    expect(placements[0]).toMatchObject({
      centerX: 250,
      centerY: 300,
      width: 300,
      height: 150,
      x: 100,
      y: 225,
      opacity: 0.4,
      rotationDeg: -45,
    });
  });

  it("clamps out-of-range inputs and returns empty array for invalid dimensions", () => {
    expect(computePlacements({ width: 0, height: 500 }, watermark, DEFAULT_WATERMARK_CONFIG)).toEqual([]);
    expect(computePlacements(media, { width: 100, height: 0 }, DEFAULT_WATERMARK_CONFIG)).toEqual([]);

    const clamped = computePlacements(
      media,
      watermark,
      makeConfig({
        positionPreset: "top-left",
        scalePercent: 2, // clamps to 5% => width 50, height 25
        marginPercent: 30, // clamps to 20% => 100px
        opacity: 150, // clamps to 1
        rotationDeg: -270, // clamps to -180
      })
    );
    expect(clamped[0]).toMatchObject({
      width: 50,
      height: 25,
      x: 100,
      y: 100,
      opacity: 1,
      rotationDeg: -180,
    });
  });

  it("generates repeating grid placements in Mode Tiling preserving aspect ratio", () => {
    const looseTiling = computePlacements(
      media,
      watermark,
      makeConfig({
        mode: "tiling",
        scalePercent: 20,
        tileSpacingPercent: 40,
        rotationDeg: -30,
      })
    );
    const denseTiling = computePlacements(
      media,
      watermark,
      makeConfig({
        mode: "tiling",
        scalePercent: 20,
        tileSpacingPercent: 10,
        rotationDeg: -30,
      })
    );

    expect(looseTiling.length).toBeGreaterThan(3);
    expect(denseTiling.length).toBeGreaterThan(looseTiling.length);
    for (const tile of looseTiling) {
      expect(tile.width).toBe(200);
      expect(tile.height).toBe(100);
      expect(tile.rotationDeg).toBe(-30);
    }
  });

  it("converts pointer drag delta and resize delta accurately with clamping", () => {
    const mediaRect = { left: 100, top: 50, width: 400, height: 200 };

    const moved = pointerDeltaToNormalizedPos(
      mediaRect,
      { xRatio: 0.5, yRatio: 0.5 },
      { x: 100, y: -50 }
    );
    expect(moved.xRatio).toBeCloseTo(0.75, 5);
    expect(moved.yRatio).toBeCloseTo(0.25, 5);

    const clampedMoved = pointerDeltaToNormalizedPos(
      mediaRect,
      { xRatio: 0.9, yRatio: 0.1 },
      { x: 200, y: -200 }
    );
    expect(clampedMoved).toEqual({ xRatio: 1, yRatio: 0 });

    const resized = resizeDeltaToScalePercent(mediaRect, 25, 40); // +10% of 400px
    expect(resized).toBeCloseTo(35, 5);
    expect(resizeDeltaToScalePercent(mediaRect, 10, -200)).toBe(5);
    expect(resizeDeltaToScalePercent(mediaRect, 90, 200)).toBe(100);
  });
});

