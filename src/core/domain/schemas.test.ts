import { describe, expect, it } from "vitest";
import {
  ConfirmWatermarkRequestSchema,
  DEFAULT_WATERMARK_CONFIG,
  PatchSettingsRequestSchema,
  PresignResultRequestSchema,
  PresignWatermarkRequestSchema,
  WatermarkConfigSchema,
} from "./index";

describe("Domain Zod Schemas (T-003)", () => {
  it("validates WatermarkConfig defaults and rejects out-of-range bounds", () => {
    const ok = WatermarkConfigSchema.safeParse(DEFAULT_WATERMARK_CONFIG);
    expect(ok.success).toBe(true);

    expect(
      WatermarkConfigSchema.safeParse({ ...DEFAULT_WATERMARK_CONFIG, scalePercent: 4 }).success
    ).toBe(false);
    expect(
      WatermarkConfigSchema.safeParse({ ...DEFAULT_WATERMARK_CONFIG, opacity: 101 }).success
    ).toBe(false);
    expect(
      WatermarkConfigSchema.safeParse({ ...DEFAULT_WATERMARK_CONFIG, marginPercent: 25 }).success
    ).toBe(false);
    expect(
      WatermarkConfigSchema.safeParse({ ...DEFAULT_WATERMARK_CONFIG, rotationDeg: 181 }).success
    ).toBe(false);
    expect(
      WatermarkConfigSchema.safeParse({ ...DEFAULT_WATERMARK_CONFIG, xRatio: 1.2 }).success
    ).toBe(false);
  });

  it("enforces preset watermark allowlist and 10 MB size ceiling", () => {
    const valid = PresignWatermarkRequestSchema.safeParse({
      name: "Logo Toko",
      mime_type: "image/png",
      file_size_bytes: 512_000,
      width: 600,
      height: 300,
    });
    expect(valid.success).toBe(true);

    const tooLarge = PresignWatermarkRequestSchema.safeParse({
      name: "Logo Besar",
      mime_type: "image/png",
      file_size_bytes: 10 * 1024 * 1024 + 1,
      width: 600,
      height: 300,
    });
    expect(tooLarge.success).toBe(false);

    const badMime = PresignWatermarkRequestSchema.safeParse({
      name: "Script",
      mime_type: "image/svg+xml",
      file_size_bytes: 1024,
      width: 100,
      height: 100,
    });
    expect(badMime.success).toBe(false);

    const validConfirm = ConfirmWatermarkRequestSchema.safeParse({
      storage_key: "watermarks/00000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111111.png",
      name: "Logo Toko",
      mime_type: "image/png",
      file_size_bytes: 512_000,
      width: 600,
      height: 300,
      set_as_default: true,
    });
    expect(validConfirm.success).toBe(true);
  });

  it("validates result presign payload and media_type consistency", () => {
    const validImage = PresignResultRequestSchema.safeParse({
      media_type: "image",
      original_filename: "produk-sepatu.jpg",
      output_format: "webp",
      mime_type: "image/webp",
      file_size_bytes: 2_400_000,
      thumbnail_size_bytes: 18_500,
      width: 1920,
      height: 1080,
      watermark_id: null,
      config_snapshot: DEFAULT_WATERMARK_CONFIG,
    });
    expect(validImage.success).toBe(true);

    const mismatchedVideo = PresignResultRequestSchema.safeParse({
      media_type: "video",
      original_filename: "promo.mp4",
      output_format: "png",
      mime_type: "image/png",
      file_size_bytes: 5_000_000,
      thumbnail_size_bytes: 12_000,
      config_snapshot: DEFAULT_WATERMARK_CONFIG,
    });
    expect(mismatchedVideo.success).toBe(false);
  });

  it("validates partial settings updates matching Postgres user_settings", () => {
    const ok = PatchSettingsRequestSchema.safeParse({
      theme: "dark",
      auto_save_results: true,
      default_scale_percent: 30,
      default_image_format: "webp",
    });
    expect(ok.success).toBe(true);

    const badTheme = PatchSettingsRequestSchema.safeParse({
      theme: "neon",
    });
    expect(badTheme.success).toBe(false);
  });
});
