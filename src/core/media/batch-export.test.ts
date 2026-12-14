import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import {
  buildUniqueOutputFilename,
  exportWatermarkedImageBatch,
} from "./batch-export";

describe("batch-export", () => {
  it("deduplicates colliding output filenames across mixed source extensions", () => {
    const used = new Set<string>();
    expect(buildUniqueOutputFilename("foto.jpg", "png", used)).toBe(
      "foto-watermarked.png",
    );
    expect(buildUniqueOutputFilename("foto.png", "png", used)).toBe(
      "foto-2-watermarked.png",
    );
    expect(buildUniqueOutputFilename("FOTO.webp", "png", used)).toBe(
      "FOTO-3-watermarked.png",
    );
    expect(buildUniqueOutputFilename(".png", "jpg", used)).toBe(
      "watermark-studio-watermarked.jpg",
    );
  });

  it("renders and triggers separate downloads for every uploaded image in individual mode", async () => {
    const files = [
      new File(["one"], "produk-1.jpg", { type: "image/jpeg" }),
      new File(["two"], "produk-2.png", { type: "image/png" }),
      new File(["three"], "produk-1.webp", { type: "image/webp" }),
    ];
    const watermarkBlob = new Blob(["wm"], { type: "image/png" });
    const downloaded: Array<{ filename: string; size: number }> = [];
    const progressEvents: number[] = [];

    const renderImage = vi.fn(async (src: Blob) => {
      const f = src as File;
      return {
        outputBlob: new Blob([`out:${f.name}`], { type: "image/png" }),
        thumbnailBlob: new Blob(["thumb"], { type: "image/webp" }),
        mimeType: "image/png",
        format: "png" as const,
        width: 1200,
        height: 800,
      };
    });

    const summary = await exportWatermarkedImageBatch({
      items: files.map((file, idx) => ({ id: `id-${idx}`, file })),
      watermarkBlob,
      config: { ...DEFAULT_WATERMARK_CONFIG, imageFormat: "png" },
      downloadMode: "individual",
      delayMs: 0,
      renderImage,
      triggerDownload: (blob, filename) => {
        downloaded.push({ filename, size: blob.size });
      },
      onProgress: (p) => progressEvents.push(p.current),
    });

    expect(renderImage).toHaveBeenCalledTimes(3);
    expect(downloaded.map((d) => d.filename)).toEqual([
      "produk-1-watermarked.png",
      "produk-2-watermarked.png",
      "produk-1-2-watermarked.png",
    ]);
    expect(progressEvents).toEqual([1, 2, 3]);
    expect(summary.items).toHaveLength(3);
    expect(summary.failed).toHaveLength(0);
    expect(summary.zipFilename).toBeUndefined();
  });

  it("bundles all rendered images into 1 ZIP download in zip mode", async () => {
    const files = [
      new File(["a"], "a.jpg", { type: "image/jpeg" }),
      new File(["b"], "b.jpg", { type: "image/jpeg" }),
    ];
    const downloaded: Array<{ blob: Blob; filename: string }> = [];

    const summary = await exportWatermarkedImageBatch({
      items: files.map((file, idx) => ({ id: `id-${idx}`, file })),
      watermarkBlob: new Blob(["wm"], { type: "image/png" }),
      config: { ...DEFAULT_WATERMARK_CONFIG, imageFormat: "webp" },
      downloadMode: "zip",
      delayMs: 0,
      renderImage: async (src) => {
        const f = src as File;
        return {
          outputBlob: new Blob([`rendered:${f.name}`], { type: "image/webp" }),
          thumbnailBlob: new Blob(["thumb"], { type: "image/webp" }),
          mimeType: "image/webp",
          format: "webp",
          width: 800,
          height: 600,
        };
      },
      triggerDownload: (blob, filename) => {
        downloaded.push({ blob, filename });
      },
    });

    expect(downloaded).toHaveLength(1);
    expect(downloaded[0]?.filename).toBe("watermark-studio-2-gambar.zip");
    expect(downloaded[0]?.blob.type).toBe("application/zip");
    expect(summary.zipFilename).toBe("watermark-studio-2-gambar.zip");
    expect(summary.items).toHaveLength(2);
  });

  it("continues remaining exports when one image fails and reports partial failures", async () => {
    const files = [
      new File(["ok1"], "ok1.png", { type: "image/png" }),
      new File(["bad"], "bad.png", { type: "image/png" }),
      new File(["ok2"], "ok2.png", { type: "image/png" }),
    ];
    const downloaded: string[] = [];

    const summary = await exportWatermarkedImageBatch({
      items: files.map((file, idx) => ({ id: `id-${idx}`, file })),
      watermarkBlob: new Blob(["wm"], { type: "image/png" }),
      config: DEFAULT_WATERMARK_CONFIG,
      downloadMode: "individual",
      delayMs: 0,
      renderImage: async (src) => {
        const f = src as File;
        if (f.name === "bad.png") {
          throw new Error("File rusak");
        }
        return {
          outputBlob: new Blob(["ok"], { type: "image/png" }),
          thumbnailBlob: new Blob(["thumb"], { type: "image/webp" }),
          mimeType: "image/png",
          format: "png",
          width: 640,
          height: 480,
        };
      },
      triggerDownload: (_blob, filename) => downloaded.push(filename),
    });

    expect(downloaded).toEqual([
      "ok1-watermarked.png",
      "ok2-watermarked.png",
    ]);
    expect(summary.items).toHaveLength(2);
    expect(summary.failed).toEqual([
      { id: "id-1", sourceName: "bad.png", error: "File rusak" },
    ]);
  });
});
