import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import {
  buildVideoWatermarkArgs,
  evaluateVideoAdvisory,
  FFMPEG_CORE_PATH,
  FFMPEG_WASM_PATH,
  FfmpegVideoEngine,
  validateSourceVideoFile,
  type FfmpegInstanceLike,
} from "./ffmpeg-engine";

describe("Self-hosted FFmpeg.wasm bundle & FfmpegVideoEngine (T-012)", () => {
  it("bundles ffmpeg.js, 814.ffmpeg.js, ffmpeg-core.js, and ffmpeg-core.wasm locally under public/vendor/ffmpeg/", () => {
    const wrapperFile = path.join(
      process.cwd(),
      "public",
      "vendor",
      "ffmpeg",
      "ffmpeg.js",
    );
    const workerChunkFile = path.join(
      process.cwd(),
      "public",
      "vendor",
      "ffmpeg",
      "814.ffmpeg.js",
    );
    const coreFile = path.join(
      process.cwd(),
      "public",
      "vendor",
      "ffmpeg",
      "ffmpeg-core.js",
    );
    const wasmFile = path.join(
      process.cwd(),
      "public",
      "vendor",
      "ffmpeg",
      "ffmpeg-core.wasm",
    );

    expect(existsSync(wrapperFile)).toBe(true);
    expect(existsSync(workerChunkFile)).toBe(true);
    expect(existsSync(coreFile)).toBe(true);
    expect(existsSync(wasmFile)).toBe(true);
    expect(FFMPEG_CORE_PATH).toBe("/vendor/ffmpeg/ffmpeg-core.js");
    expect(FFMPEG_WASM_PATH).toBe("/vendor/ffmpeg/ffmpeg-core.wasm");
  });

  it("builds deterministic MP4 overlay command and soft advisories", () => {
    const args = buildVideoWatermarkArgs("input.webm");
    expect(args).toContain("overlay.png");
    expect(args).toContain("[0:v][1:v]overlay=0:0:format=auto");
    expect(args).toContain("output.mp4");

    expect(
      validateSourceVideoFile({ type: "video/mp4", name: "clip.mp4", size: 1024 })
        .valid,
    ).toBe(true);
    expect(
      validateSourceVideoFile({ type: "image/png", name: "photo.png", size: 1024 })
        .valid,
    ).toBe(false);

    const comfortableVideo = evaluateVideoAdvisory({
      sizeBytes: 250 * 1024 * 1024,
      durationSeconds: 300,
      width: 3840,
      height: 2160,
    });
    expect(comfortableVideo.hasWarning).toBe(false);
    expect(comfortableVideo.warnings).toHaveLength(0);

    const advisory = evaluateVideoAdvisory({
      sizeBytes: 550 * 1024 * 1024,
      durationSeconds: 720,
      width: 4096,
      height: 2160,
    });
    expect(advisory.hasWarning).toBe(true);
    expect(advisory.warnings).toHaveLength(3);
  });

  it("lazy-loads once, reports 0-100% progress, cleans MEMFS, and terminates on cancel", async () => {
    let progressHandler: ((e: { progress: number }) => void) | null = null;
    const deletedFiles: string[] = [];
    const writtenFiles: string[] = [];

    const fakeInstance: FfmpegInstanceLike = {
      loaded: false,
      on: vi.fn((_event, cb) => {
        progressHandler = cb;
      }),
      off: vi.fn(() => {
        progressHandler = null;
      }),
      load: vi.fn(async () => {
        fakeInstance.loaded = true;
        return true;
      }),
      writeFile: vi.fn(async (name) => {
        writtenFiles.push(name);
        return true;
      }),
      exec: vi.fn(async () => {
        progressHandler?.({ progress: 0.45 });
        progressHandler?.({ progress: 0.9 });
        return 0;
      }),
      readFile: vi.fn(async () => new Uint8Array([1, 2, 3, 4])),
      deleteFile: vi.fn(async (name) => {
        deletedFiles.push(name);
        return true;
      }),
      terminate: vi.fn(() => {
        fakeInstance.loaded = false;
      }),
    };

    const resolveAssetUrl = vi.fn(async (p: string) => `blob:local${p}`);
    const engine = new FfmpegVideoEngine({
      createInstance: async () => fakeInstance,
      resolveAssetUrl,
      renderOverlayPng: vi.fn(
        async () => new Blob(["png"], { type: "image/png" }),
      ),
    });

    expect(engine.isLoaded).toBe(false);

    const progressValues: number[] = [];
    const result = await engine.processVideoWatermark({
      videoFile: new File(["video"], "demo.mp4", { type: "video/mp4" }),
      videoWidth: 1280,
      videoHeight: 720,
      watermarkFile: new Blob(["wm"], { type: "image/png" }),
      config: DEFAULT_WATERMARK_CONFIG,
      onProgress: (pct) => progressValues.push(pct),
    });

    expect(engine.isLoaded).toBe(true);
    expect(resolveAssetUrl).toHaveBeenCalledWith(
      FFMPEG_CORE_PATH,
      "text/javascript",
    );
    expect(resolveAssetUrl).toHaveBeenCalledWith(
      FFMPEG_WASM_PATH,
      "application/wasm",
    );
    expect(writtenFiles).toEqual(["input.mp4", "overlay.png"]);
    expect(deletedFiles).toEqual(["input.mp4", "overlay.png", "output.mp4"]);
    expect(progressValues).toEqual([45, 90, 100]);
    expect(result.mimeType).toBe("video/mp4");

    engine.cancel();
    expect(fakeInstance.terminate).toHaveBeenCalledTimes(1);
    expect(engine.isLoaded).toBe(false);
  });
});
