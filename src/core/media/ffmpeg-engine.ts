import { ALLOWED_VIDEO_MIME_TYPES } from "@/core/constants";
import type {
  VideoMotionMode,
  WatermarkConfig,
  WatermarkMode,
  WatermarkProtectionLevel,
} from "@/core/domain/watermark-config";
import { renderWatermarkVideoOverlayPng } from "@/core/media/canvas-engine";

export const FFMPEG_WRAPPER_PATH = "/vendor/ffmpeg/ffmpeg.js";
export const FFMPEG_CORE_PATH = "/vendor/ffmpeg/ffmpeg-core.js";
export const FFMPEG_WASM_PATH = "/vendor/ffmpeg/ffmpeg-core.wasm";
export const FFMPEG_VENDOR_CACHE_NAME = "wm-studio-ffmpeg-vendor-v1";

export const VIDEO_SOFT_LIMIT_BYTES = 500 * 1024 * 1024;
export const VIDEO_SOFT_LIMIT_SECONDS = 600;
export const VIDEO_SOFT_LIMIT_LONG_EDGE_PX = 3840;

export interface VideoAdvisory {
  hasWarning: boolean;
  warnings: string[];
}

export interface FfmpegProgressEvent {
  progress: number;
  time?: number;
}

export interface FfmpegInstanceLike {
  loaded: boolean;
  on: (event: "progress", cb: (event: FfmpegProgressEvent) => void) => void;
  off: (event: "progress", cb: (event: FfmpegProgressEvent) => void) => void;
  load: (config: { coreURL: string; wasmURL: string }) => Promise<boolean>;
  writeFile: (path: string, data: Uint8Array) => Promise<boolean>;
  exec: (args: string[]) => Promise<number>;
  readFile: (path: string) => Promise<Uint8Array | string>;
  deleteFile: (path: string) => Promise<boolean>;
  terminate: () => void;
}

export interface FfmpegRuntimeDeps {
  createInstance: () => Promise<FfmpegInstanceLike>;
  resolveAssetUrl: (
    path: string,
    mimeType: string,
    signal?: AbortSignal,
  ) => Promise<string>;
  renderOverlayPng: typeof renderWatermarkVideoOverlayPng;
}

export interface RenderVideoParams {
  videoFile: Blob & { name?: string };
  videoWidth: number;
  videoHeight: number;
  watermarkFile: Blob;
  config: WatermarkConfig;
  onProgress?: (percent: number) => void;
  onStatus?: (message: string) => void;
}

export interface RenderedVideoOutput {
  outputBlob: Blob;
  mimeType: "video/mp4";
  width: number;
  height: number;
}

/**
 * Validates whether a local video file uses an accepted MIME type or extension.
 */
export function validateSourceVideoFile(file: {
  type: string;
  name?: string;
  size: number;
}): { valid: boolean; error?: string } {
  const lowerName = (file.name ?? "").toLowerCase();
  const hasAllowedExt =
    lowerName.endsWith(".mp4") ||
    lowerName.endsWith(".webm") ||
    lowerName.endsWith(".mov");

  const hasAllowedMime = ALLOWED_VIDEO_MIME_TYPES.includes(
    file.type as (typeof ALLOWED_VIDEO_MIME_TYPES)[number],
  );

  if (!hasAllowedMime && !hasAllowedExt) {
    return {
      valid: false,
      error: "Format video harus MP4, WebM, atau MOV.",
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: "File video kosong atau tidak terbaca.",
    };
  }
  return { valid: true };
}

/**
 * Evaluates adaptive soft performance advisories for large/long/4K videos without hard-blocking.
 */
export function evaluateVideoAdvisory(meta: {
  sizeBytes: number;
  durationSeconds?: number;
  width?: number;
  height?: number;
}): VideoAdvisory {
  const warnings: string[] = [];

  if (meta.sizeBytes > VIDEO_SOFT_LIMIT_BYTES) {
    warnings.push(
      "Ukuran video melebihi 500 MB; proses render di memori browser mungkin memerlukan waktu lebih lama.",
    );
  }
  if ((meta.durationSeconds ?? 0) > VIDEO_SOFT_LIMIT_SECONDS) {
    warnings.push(
      "Durasi video di atas 10 menit; pastikan tab browser tetap terbuka selama proses render MP4.",
    );
  }
  if (
    Math.max(meta.width ?? 0, meta.height ?? 0) > VIDEO_SOFT_LIMIT_LONG_EDGE_PX
  ) {
    warnings.push(
      "Resolusi di atas 4K (lebih dari 3840px) terdeteksi; perangkat mobile disarankan memakai video hingga 4K.",
    );
  }

  return {
    hasWarning: warnings.length > 0,
    warnings,
  };
}

export function normalizeVideoExtension(
  filename?: string,
  mimeType?: string,
): "mp4" | "webm" | "mov" {
  const lower = (filename ?? "").toLowerCase();
  if (lower.endsWith(".webm") || mimeType === "video/webm") return "webm";
  if (lower.endsWith(".mov") || mimeType === "video/quicktime") return "mov";
  return "mp4";
}

export interface VideoWatermarkBuildOptions {
  motionMode?: VideoMotionMode;
  mode?: WatermarkMode;
  protectionLevel?: WatermarkProtectionLevel;
  forensicEnabled?: boolean;
  ownerTag?: string;
}

function sanitizeMetadataTag(raw?: string): string {
  const cleaned = (raw ?? "WATERMARK-STUDIO")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_@.-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 32);
  return cleaned || "WATERMARK-STUDIO";
}

function buildOverlayFilterGraph(
  motionMode: VideoMotionMode,
  mode: WatermarkMode,
): string {
  if (motionMode === "floating") {
    if (mode === "tiling") {
      return "[0:v][1:v]overlay=x='(W-w)/2+((w-W)*0.42)*sin(0.85*if(isnan(t),0,t))':y='(H-h)/2+((h-H)*0.42)*cos(0.62*if(isnan(t),0,t))':format=auto,scale=trunc(iw/2)*2:trunc(ih/2)*2[vout]";
    }
    return "[0:v][1:v]overlay=x='max(0,W-w)/2+(max(0,W-w)*0.36)*sin(0.85*if(isnan(t),0,t))':y='max(0,H-h)/2+(max(0,H-h)*0.32)*cos(0.62*if(isnan(t),0,t))':format=auto,scale=trunc(iw/2)*2:trunc(ih/2)*2[vout]";
  }

  if (motionMode === "zone-hop") {
    const safeT = "if(isnan(t),0,t)";
    if (mode === "tiling") {
      const m = `mod(${safeT},10)`;
      const xExpr = `if(lt(${m},2.5),(W-w)*0.12,if(lt(${m},5),(W-w)*0.88,if(lt(${m},7.5),(W-w)*0.22,(W-w)*0.78)))`;
      const yExpr = `if(lt(${m},2.5),(H-h)*0.15,if(lt(${m},5),(H-h)*0.82,if(lt(${m},7.5),(H-h)*0.75,(H-h)*0.20)))`;
      return `[0:v][1:v]overlay=x='${xExpr}':y='${yExpr}':format=auto,scale=trunc(iw/2)*2:trunc(ih/2)*2[vout]`;
    }
    const m = `mod(${safeT},15)`;
    const xExpr = `max(0,W-w)*if(lt(${m},3),0.08,if(lt(${m},6),0.92,if(lt(${m},9),0.92,if(lt(${m},12),0.08,0.5))))`;
    const yExpr = `max(0,H-h)*if(lt(${m},3),0.08,if(lt(${m},6),0.92,if(lt(${m},9),0.1,if(lt(${m},12),0.9,0.5))))`;
    return `[0:v][1:v]overlay=x='${xExpr}':y='${yExpr}':format=auto,scale=trunc(iw/2)*2:trunc(ih/2)*2[vout]`;
  }

  return "[1:v][0:v]scale2ref[wm][base];[base][wm]overlay=0:0:format=auto,scale=trunc(iw/2)*2:trunc(ih/2)*2[vout]";
}

/**
 * Builds deterministic FFmpeg arguments compositing overlay.png over the full video duration.
 */
export function buildVideoWatermarkArgs(
  inputFilename: string,
  options: VideoWatermarkBuildOptions = {},
): string[] {
  const motionMode = options.motionMode ?? "static";
  const mode = options.mode ?? "single";
  const protectionLevel = options.protectionLevel ?? "standard";
  const filterGraph = buildOverlayFilterGraph(motionMode, mode);

  const args = [
    "-i",
    inputFilename,
    "-i",
    "overlay.png",
    "-filter_complex",
    filterGraph,
    "-map",
    "[vout]",
    "-map",
    "0:a?",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
  ];

  if (options.forensicEnabled || protectionLevel !== "standard") {
    args.push(
      "-metadata",
      `comment=WatermarkStudio|v1|${sanitizeMetadataTag(options.ownerTag)}|${protectionLevel}|${motionMode}`,
    );
  }

  args.push("-movflags", "+faststart", "output.mp4");
  return args;
}

async function fetchWithCacheStorage(
  path: string,
  mimeType: string,
  signal?: AbortSignal,
): Promise<string> {
  if (typeof window === "undefined") {
    throw new Error("FFmpeg.wasm hanya dapat dijalankan di browser.");
  }

  let response: Response | undefined;
  if ("caches" in window) {
    try {
      const cache = await window.caches.open(FFMPEG_VENDOR_CACHE_NAME);
      response = (await cache.match(path)) ?? undefined;
      if (!response) {
        const fetched = await fetch(path, { signal });
        if (fetched.ok) {
          await cache.put(path, fetched.clone());
        }
        response = fetched;
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      response = undefined;
    }
  }

  if (!response) {
    response = await fetch(path, { signal });
  }

  if (!response.ok) {
    throw new Error(`Gagal memuat aset self-hosted ${path} (${response.status}).`);
  }

  const buffer = await response.arrayBuffer();
  const blob = new Blob([buffer], { type: mimeType });
  return URL.createObjectURL(blob);
}

async function loadSelfHostedFfmpegScript(): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("FFmpeg.wasm hanya tersedia di browser.");
  }
  const win = window as Window & {
    FFmpegWASM?: { FFmpeg: new () => FfmpegInstanceLike };
  };
  if (win.FFmpegWASM?.FFmpeg) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${FFMPEG_WRAPPER_PATH}"]`,
    );
    if (existing) {
      if (win.FFmpegWASM?.FFmpeg) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          existing.remove();
          reject(new Error("Gagal memuat /vendor/ffmpeg/ffmpeg.js."));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = FFMPEG_WRAPPER_PATH;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("Gagal memuat /vendor/ffmpeg/ffmpeg.js."));
    };
    document.head.appendChild(script);
  });
}

async function defaultCreateInstance(): Promise<FfmpegInstanceLike> {
  await loadSelfHostedFfmpegScript();
  const win = window as Window & {
    FFmpegWASM?: { FFmpeg: new () => FfmpegInstanceLike };
  };
  const FfmpegCtor = win.FFmpegWASM?.FFmpeg;
  if (!FfmpegCtor) {
    throw new Error("Engine FFmpeg lokal gagal diinisialisasi di browser.");
  }
  return new FfmpegCtor();
}

const DEFAULT_RUNTIME_DEPS: FfmpegRuntimeDeps = {
  createInstance: defaultCreateInstance,
  resolveAssetUrl: fetchWithCacheStorage,
  renderOverlayPng: renderWatermarkVideoOverlayPng,
};

/**
 * Lazy-loaded FFmpeg.wasm video watermarking wrapper hosted strictly under `/vendor/ffmpeg/`.
 */
export class FfmpegVideoEngine {
  private readonly deps: FfmpegRuntimeDeps;
  private instance: FfmpegInstanceLike | null = null;
  private loadPromise: Promise<FfmpegInstanceLike> | null = null;
  private fetchAbortController: AbortController | null = null;
  private createdBlobUrls: string[] = [];
  private cancelled = false;
  private isBusy = false;
  private runEpoch = 0;

  constructor(deps: Partial<FfmpegRuntimeDeps> = {}) {
    this.deps = { ...DEFAULT_RUNTIME_DEPS, ...deps };
  }

  get isLoaded(): boolean {
    return Boolean(this.instance?.loaded);
  }

  private revokeVendorUrls(): void {
    for (const url of this.createdBlobUrls) {
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
    }
    this.createdBlobUrls = [];
  }

  /**
   * Lazily initializes FFmpeg.wasm from local `/vendor/ffmpeg/` assets.
   */
  async ensureLoaded(
    onStatus?: (message: string) => void,
  ): Promise<FfmpegInstanceLike> {
    if (this.instance?.loaded) {
      return this.instance;
    }

    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.cancelled = false;
    const loadEpoch = this.runEpoch;
    this.fetchAbortController?.abort();
    const abortController = new AbortController();
    this.fetchAbortController = abortController;
    this.loadPromise = (async () => {
      onStatus?.("Menyiapkan engine video lokal (/vendor/ffmpeg/)...");
      const [instRes, coreRes, wasmRes] = await Promise.allSettled([
        this.deps.createInstance(),
        this.deps.resolveAssetUrl(
          FFMPEG_CORE_PATH,
          "text/javascript",
          abortController.signal,
        ),
        this.deps.resolveAssetUrl(
          FFMPEG_WASM_PATH,
          "application/wasm",
          abortController.signal,
        ),
      ]);

      if (coreRes.status === "fulfilled") {
        this.createdBlobUrls.push(coreRes.value);
      }
      if (wasmRes.status === "fulfilled") {
        this.createdBlobUrls.push(wasmRes.value);
      }

      if (instRes.status === "rejected") throw instRes.reason;
      if (coreRes.status === "rejected") throw coreRes.reason;
      if (wasmRes.status === "rejected") throw wasmRes.reason;

      const ffmpeg = instRes.value;
      const coreURL = coreRes.value;
      const wasmURL = wasmRes.value;

      if (this.cancelled || loadEpoch !== this.runEpoch) {
        ffmpeg.terminate();
        this.revokeVendorUrls();
        throw new Error("Proses video dibatalkan pengguna.");
      }

      await ffmpeg.load({ coreURL, wasmURL });

      if (this.cancelled || loadEpoch !== this.runEpoch) {
        ffmpeg.terminate();
        this.revokeVendorUrls();
        throw new Error("Proses video dibatalkan pengguna.");
      }

      if (this.fetchAbortController === abortController) {
        this.fetchAbortController = null;
      }
      this.instance = ffmpeg;
      return ffmpeg;
    })().catch((error) => {
      if (this.fetchAbortController === abortController) {
        this.fetchAbortController = null;
      }
      this.loadPromise = null;
      this.revokeVendorUrls();
      throw error;
    });

    return this.loadPromise;
  }

  /**
   * Applies full-duration transparent PNG watermark overlay onto a local video file and returns MP4 Blob.
   */
  async processVideoWatermark(
    params: RenderVideoParams,
  ): Promise<RenderedVideoOutput> {
    if (this.isBusy) {
      throw new Error("Proses render video lain sedang berjalan.");
    }

    this.isBusy = true;
    this.cancelled = false;
    const runEpoch = this.runEpoch;
    params.onStatus?.("Membuat lapisan overlay watermark...");

    let activeFfmpeg: FfmpegInstanceLike | null = null;
    const ext = normalizeVideoExtension(
      params.videoFile.name,
      params.videoFile.type,
    );
    const inputName = `input.${ext}`;
    const handleProgress = (event: FfmpegProgressEvent) => {
      if (this.cancelled || runEpoch !== this.runEpoch) return;
      const pct = Math.min(
        100,
        Math.max(0, Math.round((event.progress || 0) * 100)),
      );
      params.onProgress?.(pct);
    };

    try {
      const overlayBlob = await this.deps.renderOverlayPng(
        { width: params.videoWidth, height: params.videoHeight },
        params.watermarkFile,
        params.config,
      );
      if (this.cancelled || runEpoch !== this.runEpoch) {
        throw new Error("Proses render video dibatalkan.");
      }

      const ffmpeg = await this.ensureLoaded(params.onStatus);
      activeFfmpeg = ffmpeg;
      if (this.cancelled || runEpoch !== this.runEpoch) {
        throw new Error("Proses render video dibatalkan.");
      }

      const [videoBytes, overlayBytes] = await Promise.all([
        params.videoFile.arrayBuffer().then((buf) => new Uint8Array(buf)),
        overlayBlob.arrayBuffer().then((buf) => new Uint8Array(buf)),
      ]);
      if (this.cancelled || runEpoch !== this.runEpoch) {
        throw new Error("Proses render video dibatalkan.");
      }

      ffmpeg.on("progress", handleProgress);
      params.onStatus?.("Merender video MP4 di browser...");
      await ffmpeg.writeFile(inputName, videoBytes);
      await ffmpeg.writeFile("overlay.png", overlayBytes);

      const exitCode = await ffmpeg.exec(
        buildVideoWatermarkArgs(inputName, {
          motionMode: params.config.videoMotionMode,
          mode: params.config.mode,
          protectionLevel: params.config.protectionLevel,
          forensicEnabled: params.config.forensicEnabled,
          ownerTag: params.config.forensicOwnerTag,
        }),
      );
      if (this.cancelled || runEpoch !== this.runEpoch) {
        throw new Error("Proses render video dibatalkan.");
      }
      if (exitCode !== 0) {
        throw new Error(`FFmpeg menghentikan render (kode ${exitCode}).`);
      }

      const rawOutput = await ffmpeg.readFile("output.mp4");
      const outputBytes =
        typeof rawOutput === "string"
          ? new TextEncoder().encode(rawOutput)
          : new Uint8Array(rawOutput);

      params.onProgress?.(100);
      return {
        outputBlob: new Blob([outputBytes], { type: "video/mp4" }),
        mimeType: "video/mp4",
        width: params.videoWidth,
        height: params.videoHeight,
      };
    } catch (error) {
      if (this.cancelled || runEpoch !== this.runEpoch) {
        throw new Error("Proses render video dibatalkan.");
      }
      if (this.instance && activeFfmpeg === this.instance) {
        this.instance.terminate();
        this.instance = null;
        this.loadPromise = null;
        this.revokeVendorUrls();
      }
      throw error;
    } finally {
      if (runEpoch === this.runEpoch) {
        this.isBusy = false;
      }
      if (activeFfmpeg) {
        activeFfmpeg.off("progress", handleProgress);
        await Promise.allSettled([
          activeFfmpeg.deleteFile(inputName),
          activeFfmpeg.deleteFile("overlay.png"),
          activeFfmpeg.deleteFile("output.mp4"),
        ]);
      }
    }
  }

  /**
   * Aborts active encoding and terminates the underlying FFmpeg worker immediately.
   */
  cancel(): void {
    this.cancelled = true;
    this.runEpoch += 1;
    this.isBusy = false;
    this.fetchAbortController?.abort();
    this.fetchAbortController = null;
    this.instance?.terminate();
    this.instance = null;
    this.loadPromise = null;
    this.revokeVendorUrls();
  }
}

let sharedVideoEngine: FfmpegVideoEngine | null = null;

export function getSharedVideoEngine(): FfmpegVideoEngine {
  if (!sharedVideoEngine) {
    sharedVideoEngine = new FfmpegVideoEngine();
  }
  return sharedVideoEngine;
}
