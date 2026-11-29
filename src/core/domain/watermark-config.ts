import { z } from "zod";

export const WatermarkModeSchema = z.enum(["single", "tiling"]);
export type WatermarkMode = z.infer<typeof WatermarkModeSchema>;

export const PositionPresetSchema = z.enum([
  "top-left",
  "top-right",
  "center",
  "bottom-left",
  "bottom-right",
  "custom",
]);
export type PositionPreset = z.infer<typeof PositionPresetSchema>;

export const WatermarkConfigSchema = z.object({
  mode: WatermarkModeSchema,
  positionPreset: PositionPresetSchema,
  xRatio: z.number().min(0).max(1),
  yRatio: z.number().min(0).max(1),
  scalePercent: z.number().min(5).max(100),
  opacity: z.number().int().min(0).max(100),
  marginPercent: z.number().min(0).max(20),
  rotationDeg: z.number().min(-180).max(180),
  tileSpacingPercent: z.number().min(5).max(100),
});

export type WatermarkConfig = z.infer<typeof WatermarkConfigSchema>;

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig = {
  mode: "single",
  positionPreset: "bottom-right",
  xRatio: 0.9,
  yRatio: 0.9,
  scalePercent: 20,
  opacity: 75,
  marginPercent: 4,
  rotationDeg: 0,
  tileSpacingPercent: 25,
};
