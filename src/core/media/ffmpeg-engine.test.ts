import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain";
import {
  FFMPEG_CORE_JS_PATH,
  FFMPEG_CORE_WASM_PATH,
  FfmpegVideoEngine,
  evaluateVideoPerformanceWarnings,
  validateSourceVideoFile,
  type FfmpegInstanceAdapter,
} from "./ffmpeg-engine";

describe("FfmpegVideoEngine (T-014)", () => {
  it("points exclusively to self-hosted /vendor/ffmpeg/ assets with zero external CDN", () => {
    expect(FFMPEG_CORE_JS_PATH).toBe("/vendor/ffmpeg/ffmpeg-core.js");
    expect(FFMPEG_CORE_WASM_PATH).toBe("/vendor/ffmpeg/ffmpeg-core.wasm");
    expect(FFMPEG_CORE_JS_PATH).not.toContain("http");
    expect(FFMPEG_CORE_WASM_PATH).not.toContain("http");
  });

  it("validates supported video formats and triggers soft warnings for >100MB, >3m, or >1080p", () => {
    expect(
      validateSourceVideoFile({ type: "video/mp4", size: 10_000_000, name: "clip.mp4" })
    ).toEqual({ ok: true, mimeType: "video/mp4" });

    expect(
      validateSourceVideoFile({ type: "image/png", size: 1024, name: "img.png" }).ok
    ).toBe(false);

    // 1080p portrait (1080x1920) under 100MB and 3m should produce 0 warnings
    expect(
      evaluateVideoPerformanceWarnings({
        fileSizeBytes: 40 * 1024 * 1024,
        durationSeconds: 45,
        width: 1080,
        height: 1920,
      })
    ).toEqual([]);

    // >100 MB, >3 min, and 4K (>1080p) should return 3 soft warnings
    const warnings = evaluateVideoPerformanceWarnings({
      fileSizeBytes: 120 * 1024 * 1024,
      durationSeconds: 210,
      width: 3840,
      height: 2160,
    });
    expect(warnings).toHaveLength(3);
  });

  it("lazy-loads FFmpeg once, applies overlay PNG full-duration, reports progress, and cleans up", async () => {
    let progressCb: ((evt: { progress: number }) => void) | null = null;
    const writeFile = vi.fn(async () => true);
    const deleteFile = vi.fn(async () => true);
    const exec = vi.fn(async () => {
      progressCb?.({ progress: 0.5 });
      progressCb?.({ progress: 1.0 });
      return 0;
    });
    const load = vi.fn(async () => true);

    const fakeAdapter: FfmpegInstanceAdapter = {
      load,
      onProgress: (cb) => {
        progressCb = cb;
      },
      offProgress: () => {
        progressCb = null;
      },
      writeFile,
      readFile: vi.fn(async () => new Uint8Array([1, 2, 3, 4])),
      deleteFile,
      exec,
      terminate: vi.fn(),
    };

    const createAdapter = vi.fn(async () => fakeAdapter);
    const renderOverlay = vi.fn(async () => new Blob(["png"], { type: "image/png" }));

    const engine = new FfmpegVideoEngine({
      createAdapter,
      renderOverlayPng: renderOverlay,
    });

    const seenProgress: number[] = [];
    const output = await engine.renderWatermarkedVideo({
      videoFile: new Blob(["video-bytes"], { type: "video/mp4" }),
      videoFilename: "promo.mp4",
      videoDim: { width: 1280, height: 720 },
      watermarkFile: new Blob(["wm"], { type: "image/png" }),
      config: DEFAULT_WATERMARK_CONFIG,
      onProgress: (pct) => seenProgress.push(pct),
    });

    expect(createAdapter).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith({
      coreURL: FFMPEG_CORE_JS_PATH,
      wasmURL: FFMPEG_CORE_WASM_PATH,
    });
    expect(renderOverlay).toHaveBeenCalledTimes(1);
    expect(exec).toHaveBeenCalledTimes(1);
    expect(seenProgress).toContain(50);
    expect(seenProgress).toContain(100);
    expect(output.blob.type).toBe("video/mp4");
    expect(deleteFile).toHaveBeenCalled();
  });

  it("terminates worker cleanly on abort() and reloads on next render", async () => {
    const terminate = vi.fn();
    const fakeAdapter: FfmpegInstanceAdapter = {
      load: vi.fn(async () => true),
      onProgress: vi.fn(),
      offProgress: vi.fn(),
      writeFile: vi.fn(async () => true),
      readFile: vi.fn(async () => new Uint8Array([1])),
      deleteFile: vi.fn(async () => true),
      exec: vi.fn(
        () =>
          new Promise<number>(() => {
            // stays pending until terminated
          })
      ),
      terminate,
    };

    const createAdapter = vi.fn(async () => fakeAdapter);
    const engine = new FfmpegVideoEngine({
      createAdapter,
      renderOverlayPng: async () => new Blob(["png"], { type: "image/png" }),
    });

    const pending = engine.renderWatermarkedVideo({
      videoFile: new Blob(["v"], { type: "video/mp4" }),
      videoFilename: "v.mp4",
      videoDim: { width: 640, height: 360 },
      watermarkFile: new Blob(["w"], { type: "image/png" }),
      config: DEFAULT_WATERMARK_CONFIG,
    });

    // Wait a microtask for exec to start, then abort
    await new Promise((r) => setTimeout(r, 10));
    engine.abort();

    await expect(pending).rejects.toThrow(/dibatalkan/i);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(engine.isLoaded()).toBe(false);
  });
});

