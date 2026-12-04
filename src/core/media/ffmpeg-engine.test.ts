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
    expect(args).toContain(
      "[1:v][0:v]scale2ref[wm][base];[base][wm]overlay=0:0:format=auto,scale=trunc(iw/2)*2:trunc(ih/2)*2[vout]",
    );
    expect(args).toContain("[vout]");
    expect(args).toContain("-crf");
    expect(args).toContain("18");
    expect(args).not.toContain("0:v:0");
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

    const floatingArgs = buildVideoWatermarkArgs("input.mp4", {
      motionMode: "floating",
      mode: "single",
      protectionLevel: "anti-ai",
      forensicEnabled: true,
      ownerTag: "owner@studio",
    });
    const floatingFilter = floatingArgs[floatingArgs.indexOf("-filter_complex") + 1];
    expect(floatingFilter).toContain("sin(0.85*if(isnan(t),0,t))");
    expect(floatingArgs).toContain("-metadata");
    expect(floatingArgs.join(" ")).toContain("comment=WatermarkStudio|v1|OWNER@STUDIO|anti-ai|floating");

    const zoneHopTilingArgs = buildVideoWatermarkArgs("input.mp4", {
      motionMode: "zone-hop",
      mode: "tiling",
      protectionLevel: "max",
    });
    const zoneFilter = zoneHopTilingArgs[zoneHopTilingArgs.indexOf("-filter_complex") + 1];
    expect(zoneFilter).toContain("mod(if(isnan(t),0,t),10)");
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
      expect.any(AbortSignal),
    );
    expect(resolveAssetUrl).toHaveBeenCalledWith(
      FFMPEG_WASM_PATH,
      "application/wasm",
      expect.any(AbortSignal),
    );
    expect(writtenFiles).toEqual(["input.mp4", "overlay.png"]);
    expect(deletedFiles).toEqual(["input.mp4", "overlay.png", "output.mp4"]);
    expect(progressValues).toEqual([45, 90, 100]);
    expect(result.mimeType).toBe("video/mp4");

    engine.cancel();
    expect(fakeInstance.terminate).toHaveBeenCalledTimes(1);
    expect(engine.isLoaded).toBe(false);
  });

  it("terminates late load on mid-load cancel, revokes partial asset URLs, resets failed workers, and rejects concurrent runs", async () => {
    let resolveLoad: ((v: boolean) => void) | null = null;
    const lateInstance: FfmpegInstanceLike = {
      loaded: false,
      on: vi.fn(),
      off: vi.fn(),
      load: vi.fn(
        () =>
          new Promise<boolean>((res) => {
            resolveLoad = res;
          }),
      ),
      writeFile: vi.fn(async () => true),
      exec: vi.fn(async () => 0),
      readFile: vi.fn(async () => new Uint8Array([1])),
      deleteFile: vi.fn(async () => true),
      terminate: vi.fn(() => {
        lateInstance.loaded = false;
      }),
    };

    const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const cancelMidLoadEngine = new FfmpegVideoEngine({
      createInstance: async () => lateInstance,
      resolveAssetUrl: vi.fn(async (p) => `blob:late${p}`),
      renderOverlayPng: vi.fn(async () => new Blob(["png"], { type: "image/png" })),
    });

    const loadPromise = cancelMidLoadEngine.ensureLoaded();
    await vi.waitFor(() => expect(lateInstance.load).toHaveBeenCalled());
    cancelMidLoadEngine.cancel();
    resolveLoad!(true);

    await expect(loadPromise).rejects.toThrow(/dibatalkan/i);
    expect(lateInstance.terminate).toHaveBeenCalledTimes(1);
    expect(cancelMidLoadEngine.isLoaded).toBe(false);

    const partialFailEngine = new FfmpegVideoEngine({
      createInstance: async () => lateInstance,
      resolveAssetUrl: vi.fn(async (p) => {
        if (p === FFMPEG_WASM_PATH) throw new Error("wasm missing");
        return "blob:partial-core";
      }),
      renderOverlayPng: vi.fn(async () => new Blob(["png"], { type: "image/png" })),
    });
    await expect(partialFailEngine.ensureLoaded()).rejects.toThrow(/wasm missing/);
    expect(revokeSpy).toHaveBeenCalledWith("blob:partial-core");

    let runCount = 0;
    const recoverInstanceA: FfmpegInstanceLike = {
      ...lateInstance,
      loaded: true,
      load: vi.fn(async () => true),
      exec: vi.fn(async () => {
        runCount += 1;
        if (runCount === 1) throw new Error("WASM OOM");
        return 0;
      }),
      terminate: vi.fn(() => {
        recoverInstanceA.loaded = false;
      }),
    };
    const recoverEngine = new FfmpegVideoEngine({
      createInstance: async () => ({
        ...recoverInstanceA,
        loaded: false,
        load: vi.fn(async () => true),
      }),
      resolveAssetUrl: vi.fn(async (p) => `blob:rec${p}`),
      renderOverlayPng: vi.fn(async () => new Blob(["png"], { type: "image/png" })),
    });

    await expect(
      recoverEngine.processVideoWatermark({
        videoFile: new File(["v"], "a.mp4", { type: "video/mp4" }),
        videoWidth: 640,
        videoHeight: 360,
        watermarkFile: new Blob(["w"], { type: "image/png" }),
        config: DEFAULT_WATERMARK_CONFIG,
      }),
    ).rejects.toThrow(/WASM OOM/);
    expect(recoverEngine.isLoaded).toBe(false);

    // Cancel while asset fetch is pending allows immediate restart without busy lock (P1-11)
    const pendingFetchReject = { fn: null as ((err: Error) => void) | null };
    let fetchAttempt = 0;
    const cancelDuringFetchEngine = new FfmpegVideoEngine({
      createInstance: async () => ({
        ...lateInstance,
        loaded: false,
        load: vi.fn(async () => true),
      }),
      resolveAssetUrl: vi.fn(
        (p: string, _mime: string, signal?: AbortSignal) => {
          fetchAttempt += 1;
          if (fetchAttempt <= 2) {
            return new Promise<string>((_res, rej) => {
              pendingFetchReject.fn = rej;
              signal?.addEventListener(
                "abort",
                () => rej(new DOMException("Aborted", "AbortError")),
                { once: true },
              );
            });
          }
          return Promise.resolve(`blob:retry${p}`);
        },
      ),
      renderOverlayPng: vi.fn(async () => new Blob(["png"], { type: "image/png" })),
    });

    const abortedRun = cancelDuringFetchEngine.processVideoWatermark({
      videoFile: new File(["v"], "a.mp4", { type: "video/mp4" }),
      videoWidth: 640,
      videoHeight: 360,
      watermarkFile: new Blob(["w"], { type: "image/png" }),
      config: DEFAULT_WATERMARK_CONFIG,
    });
    await vi.waitFor(() => expect(fetchAttempt).toBeGreaterThanOrEqual(1));
    cancelDuringFetchEngine.cancel();
    pendingFetchReject.fn?.(new Error("aborted"));
    await expect(abortedRun).rejects.toThrow(/dibatalkan/i);

    const retryOutput = await cancelDuringFetchEngine.processVideoWatermark({
      videoFile: new File(["v"], "b.mp4", { type: "video/mp4" }),
      videoWidth: 640,
      videoHeight: 360,
      watermarkFile: new Blob(["w"], { type: "image/png" }),
      config: DEFAULT_WATERMARK_CONFIG,
    });
    expect(retryOutput.mimeType).toBe("video/mp4");

    revokeSpy.mockRestore();
  });
});
