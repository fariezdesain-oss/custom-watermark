import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import type { Canvas2DContextLike } from "@/core/media/canvas-engine";
import type { WatermarkPlacement } from "./layout-engine";
import {
  buildAntiAiSeed,
  drawAntiAiMicroGrid,
  drawAntiAiWatermarkPlacements,
  perturbPlacementsForAntiAi,
} from "./anti-ai-engine";

const SAMPLE_PLACEMENTS: WatermarkPlacement[] = [
  {
    centerX: 200,
    centerY: 150,
    width: 120,
    height: 60,
    rotationRad: 0.2,
    alpha: 0.8,
  },
  {
    centerX: 600,
    centerY: 450,
    width: 120,
    height: 60,
    rotationRad: 0.2,
    alpha: 0.8,
  },
];

describe("Anti-AI visual hardening engine", () => {
  it("leaves placements untouched in standard protection level", () => {
    const config = { ...DEFAULT_WATERMARK_CONFIG, protectionLevel: "standard" as const };
    const seed = buildAntiAiSeed(config, 800, 600);
    const out = perturbPlacementsForAntiAi(SAMPLE_PLACEMENTS, config, seed);
    expect(out).toEqual(SAMPLE_PLACEMENTS);
  });

  it("perturbs placements deterministically for anti-ai and max modes", () => {
    const config = {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "tiling" as const,
      protectionLevel: "max" as const,
    };
    const seedA = buildAntiAiSeed(config, 1000, 800);
    const seedB = buildAntiAiSeed(config, 1000, 800);
    expect(seedA).toBe(seedB);

    const p1 = perturbPlacementsForAntiAi(SAMPLE_PLACEMENTS, config, seedA);
    const p2 = perturbPlacementsForAntiAi(SAMPLE_PLACEMENTS, config, seedB);
    expect(p1).toEqual(p2);
    expect(p1[0]?.centerX).not.toBe(SAMPLE_PLACEMENTS[0]?.centerX);
    expect(p1[0]?.rotationRad).not.toBe(SAMPLE_PLACEMENTS[0]?.rotationRad);
    expect(p1[0]?.alpha).toBeGreaterThanOrEqual(0.12);
    expect(p1[0]?.alpha).toBeLessThanOrEqual(1);
  });

  it("executes single pass on standard and multi-pass + micro-grid on max", () => {
    const makeCtx = () => {
      const ops: string[] = [];
      const ctx: Canvas2DContextLike = {
        clearRect: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        drawImage: vi.fn(() => {
          ops.push(ctx.globalCompositeOperation ?? "default");
        }),
        globalAlpha: 1,
        globalCompositeOperation: "source-over",
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
      };
      return { ctx, ops };
    };

    const wm = { width: 100, height: 50 };

    const std = makeCtx();
    drawAntiAiWatermarkPlacements(
      std.ctx,
      wm,
      SAMPLE_PLACEMENTS,
      { ...DEFAULT_WATERMARK_CONFIG, protectionLevel: "standard" },
      { width: 800, height: 600 },
    );
    expect(std.ctx.drawImage).toHaveBeenCalledTimes(2);
    expect(std.ctx.stroke).not.toHaveBeenCalled();

    const max = makeCtx();
    drawAntiAiWatermarkPlacements(
      max.ctx,
      wm,
      SAMPLE_PLACEMENTS,
      { ...DEFAULT_WATERMARK_CONFIG, protectionLevel: "max" },
      { width: 800, height: 600 },
    );
    expect(max.ctx.drawImage).toHaveBeenCalledTimes(8); // difference + screen + overlay + source-over per placement
    expect(max.ops).toContain("difference");
    expect(max.ops).toContain("screen");
    expect(max.ops).toContain("overlay");
    expect(max.ops).toContain("source-over");
    expect(vi.mocked(max.ctx.stroke!).mock.calls.length).toBeGreaterThanOrEqual(40);

    const stdGridCtx = makeCtx();
    drawAntiAiMicroGrid(
      stdGridCtx.ctx,
      800,
      600,
      { ...DEFAULT_WATERMARK_CONFIG, protectionLevel: "anti-ai" },
      123,
    );
    expect(stdGridCtx.ctx.stroke).not.toHaveBeenCalled();

    const spriteCtx = makeCtx();
    drawAntiAiWatermarkPlacements(
      spriteCtx.ctx,
      wm,
      [SAMPLE_PLACEMENTS[0]!],
      { ...DEFAULT_WATERMARK_CONFIG, protectionLevel: "max" },
      { width: 800, height: 600 },
      { skipMicroGrid: true },
    );
    expect(spriteCtx.ctx.drawImage).toHaveBeenCalledTimes(4);
    expect(spriteCtx.ctx.stroke).toHaveBeenCalled();
  });
});
