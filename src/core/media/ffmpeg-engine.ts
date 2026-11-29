import type { WatermarkConfig } from "@/core/domain";
import type { Dimensions } from "@/core/watermark";
import {
  VIDEO_WARNING_BYTES,
  VIDEO_WARNING_DURATION_SECONDS,
  VIDEO_WARNING_MAX_DIMENSION,
} from "@/shared/constants";
import { renderWatermarkOverlayPng } from "./canvas-engine";

export const FFMPEG_SCRIPT_PATH = "/vendor/ffmpeg/ffmpeg.js";
export const FFMPEG_CORE_JS_PATH = "/vendor/ffmpeg/ffmpeg-core.js";
export const FFMPEG_CORE_WASM_PATH = "/vendor/ffmpeg/ffmpeg-core.wasm";

export type AllowedVideoMime = "video/mp4" | "video/webm" | "video/quicktime";

export type VideoValidationResult =
  | { ok: true; mimeType: AllowedVideoMime }
  | { ok: false; message: string };

export interface VideoMetadataSummary {
  fileSizeBytes: number;
  durationSeconds: number;
  width: number;
  height: number;
}

export interface FfmpegInstanceAdapter {
  load(urls: { coreURL: string; wasmURL: string }): Promise<boolean>;
  onProgress(cb: (event: { progress: number }) => void): void;
  offProgress(cb: (event: { progress: number }) => void): void;
  writeFile(path: string, data: Uint8Array): Promise<boolean>;
  readFile(path: string): Promise<Uint8Array>;
  deleteFile(path: string): Promise<boolean>;
  exec(args: string[]): Promise<number>;
  terminate(): void;
}

export interface FfmpegEngineDeps {
  createAdapter?: () => Promise<FfmpegInstanceAdapter>;
  renderOverlayPng?: (
    videoDim: Dimensions,
    watermarkFile: Blob,
    config: WatermarkConfig
  ) => Promise<Blob>;
}

const ALLOWED_VIDEO_MIMES = new Set<AllowedVideoMime>([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

function inferVideoMimeFromName(name?: string): AllowedVideoMime | null {
  if (!name) return null;
  const lower = name.toLowerCase();
  if (lower.endsWith(".mp4") || lower.endsWith(".m4v")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  return null;
}

export function validateSourceVideoFile(file: {
  type: string;
  size: number;
  name?: string;
}): VideoValidationResult {
  const mime =
    (ALLOWED_VIDEO_MIMES.has(file.type as AllowedVideoMime)
      ? (file.type as AllowedVideoMime)
      : inferVideoMimeFromName(file.name)) ?? null;

  if (!mime) {
    return {
      ok: false,
      message:
        "Format video tidak didukung. Gunakan file video MP4, WebM, atau MOV.",
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      message: "File video kosong atau tidak dapat dibaca.",
    };
  }

  return { ok: true, mimeType: mime };
}

export function evaluateVideoPerformanceWarnings(
  meta: VideoMetadataSummary
): string[] {
  const warnings: string[] = [];

  if (meta.fileSizeBytes > VIDEO_WARNING_BYTES) {
    warnings.push(
      "Ukuran video melebihi 100 MB. Proses render di browser mungkin memakan memori dan waktu lebih lama."
    );
  }

  if (meta.durationSeconds > VIDEO_WARNING_DURATION_SECONDS) {
    warnings.push(
      "Durasi video lebih dari 3 menit. Disarankan tetap membuka tab browser hingga ekspor selesai."
    );
  }

  const maxSide = Math.max(meta.width, meta.height);
  const minSide = Math.min(meta.width, meta.height);
  if (maxSide > VIDEO_WARNING_MAX_DIMENSION || minSide > 1080) {
    warnings.push(
      "Resolusi video di atas 1080p (misalnya 1440p atau 4K). Perangkat dengan RAM terbatas dapat berjalan lebih lambat."
    );
  }

  return warnings;
}

interface BrowserFfmpegGlobal {
  FFmpeg: new () => {
    load(opts: { coreURL: string; wasmURL: string }): Promise<boolean>;
    on(event: "progress", cb: (event: { progress: number }) => void): void;
    off(event: "progress", cb: (event: { progress: number }) => void): void;
    writeFile(path: string, data: Uint8Array): Promise<boolean>;
    readFile(path: string): Promise<Uint8Array | string>;
    deleteFile(path: string): Promise<boolean>;
    exec(args: string[]): Promise<number>;
    terminate(): void;
  };
}

function loadSelfHostedFfmpegScript(): Promise<BrowserFfmpegGlobal> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(
      new Error("FFmpeg.wasm hanya dapat dimuat di lingkungan browser.")
    );
  }

  const win = window as unknown as { FFmpegWASM?: BrowserFfmpegGlobal };
  if (win.FFmpegWASM?.FFmpeg) {
    return Promise.resolve(win.FFmpegWASM);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${FFMPEG_SCRIPT_PATH}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => {
        if (win.FFmpegWASM?.FFmpeg) resolve(win.FFmpegWASM);
        else reject(new Error("Gagal menginisialisasi skrip lokal FFmpeg."));
      });
      existing.addEventListener("error", () =>
        reject(new Error("Gagal mengunduh skrip lokal /vendor/ffmpeg/ffmpeg.js."))
      );
      return;
    }

    const script = document.createElement("script");
    script.src = FFMPEG_SCRIPT_PATH;
    script.async = true;
    script.onload = () => {
      if (win.FFmpegWASM?.FFmpeg) {
        resolve(win.FFmpegWASM);
      } else {
        reject(new Error("Skrip FFmpeg lokal tidak mengekspor FFmpegWASM."));
      }
    };
    script.onerror = () => {
      reject(new Error("Gagal memuat aset lokal /vendor/ffmpeg/ffmpeg.js."));
    };
    document.head.appendChild(script);
  });
}

async function createBrowserFfmpegAdapter(): Promise<FfmpegInstanceAdapter> {
  const { FFmpeg } = await loadSelfHostedFfmpegScript();
  const ffmpeg = new FFmpeg();

  const resolveSelfHostedUrl = (path: string) =>
    typeof window !== "undefined" && path.startsWith("/")
      ? `${window.location.origin}${path}`
      : path;

  return {
    load: ({ coreURL, wasmURL }) =>
      ffmpeg.load({
        coreURL: resolveSelfHostedUrl(coreURL),
        wasmURL: resolveSelfHostedUrl(wasmURL),
      }),
    onProgress: (cb) => ffmpeg.on("progress", cb),
    offProgress: (cb) => ffmpeg.off("progress", cb),
    writeFile: (path, data) => ffmpeg.writeFile(path, data),
    readFile: async (path) => {
      const data = await ffmpeg.readFile(path);
      if (data instanceof Uint8Array) return data;
      return new TextEncoder().encode(data);
    },
    deleteFile: (path) => ffmpeg.deleteFile(path),
    exec: (args) => ffmpeg.exec(args),
    terminate: () => ffmpeg.terminate(),
  };
}

export interface RenderVideoParams {
  videoFile: Blob;
  videoFilename: string;
  videoDim: Dimensions;
  watermarkFile: Blob;
  config: WatermarkConfig;
  onStatus?: (message: string) => void;
  onProgress?: (percent: number) => void;
}

export interface RenderVideoOutput {
  blob: Blob;
  mimeType: "video/mp4";
  width: number;
  height: number;
}

export class FfmpegVideoEngine {
  private adapter: FfmpegInstanceAdapter | null = null;
  private loaded = false;
  private loadingPromise: Promise<void> | null = null;
  private activeAbortReject: ((reason?: Error) => void) | null = null;
  private readonly createAdapter: () => Promise<FfmpegInstanceAdapter>;
  private readonly renderOverlayPng: (
    videoDim: Dimensions,
    watermarkFile: Blob,
    config: WatermarkConfig
  ) => Promise<Blob>;

  constructor(deps: FfmpegEngineDeps = {}) {
    this.createAdapter = deps.createAdapter ?? createBrowserFfmpegAdapter;
    this.renderOverlayPng =
      deps.renderOverlayPng ??
      ((dim, wm, cfg) => renderWatermarkOverlayPng(dim, wm, cfg));
  }

  isLoaded(): boolean {
    return this.loaded;
  }

  async ensureLoaded(onStatus?: (message: string) => void): Promise<void> {
    if (this.loaded && this.adapter) {
      return;
    }
    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = (async () => {
      onStatus?.("Menyiapkan engine video lokal (/vendor/ffmpeg/)...");
      const adapter = await this.createAdapter();
      await adapter.load({
        coreURL: FFMPEG_CORE_JS_PATH,
        wasmURL: FFMPEG_CORE_WASM_PATH,
      });
      this.adapter = adapter;
      this.loaded = true;
    })();

    try {
      await this.loadingPromise;
    } finally {
      this.loadingPromise = null;
    }
  }

  abort(): void {
    const rejectActive = this.activeAbortReject;
    this.activeAbortReject = null;

    if (this.adapter) {
      try {
        this.adapter.terminate();
      } catch {
        // Ignore terminate errors on already closed workers
      }
      this.adapter = null;
    }
    this.loaded = false;
    this.loadingPromise = null;

    rejectActive?.(new Error("Proses render video dibatalkan oleh pengguna."));
  }

  async renderWatermarkedVideo(
    params: RenderVideoParams
  ): Promise<RenderVideoOutput> {
    await this.ensureLoaded(params.onStatus);

    const adapter = this.adapter;
    if (!adapter) {
      throw new Error("Engine video belum siap.");
    }

    const extMatch = params.videoFilename.toLowerCase().match(/\.(mp4|webm|mov|m4v)$/);
    const inputExt = extMatch?.[1] ?? "mp4";
    const inputPath = `input.${inputExt}`;
    const overlayPath = "overlay.png";
    const outputPath = "output.mp4";

    params.onStatus?.("Membuat lapisan overlay watermark...");
    const overlayBlob = await this.renderOverlayPng(
      params.videoDim,
      params.watermarkFile,
      params.config
    );

    const videoBytes = new Uint8Array(await params.videoFile.arrayBuffer());
    const overlayBytes = new Uint8Array(await overlayBlob.arrayBuffer());

    let aborted = false;
    const progressHandler = (evt: { progress: number }) => {
      if (aborted) return;
      const pct = Math.min(100, Math.max(0, Math.round((evt.progress || 0) * 100)));
      params.onProgress?.(pct);
    };

    adapter.onProgress(progressHandler);

    try {
      await adapter.writeFile(inputPath, videoBytes);
      await adapter.writeFile(overlayPath, overlayBytes);

      params.onStatus?.("Merender watermark ke seluruh durasi video MP4...");

      const abortPromise = new Promise<never>((_, reject) => {
        this.activeAbortReject = (err) => {
          aborted = true;
          reject(err ?? new Error("Proses render video dibatalkan oleh pengguna."));
        };
      });

      const audioArgs =
        inputExt === "mp4" || inputExt === "m4v"
          ? ["-c:a", "copy"]
          : ["-c:a", "aac"];

      const execPromise = adapter.exec([
        "-i",
        inputPath,
        "-i",
        overlayPath,
        "-filter_complex",
        "[0:v][1:v]overlay=0:0:format=auto",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        ...audioArgs,
        "-movflags",
        "+faststart",
        outputPath,
      ]);

      const exitCode = await Promise.race([execPromise, abortPromise]);
      this.activeAbortReject = null;

      if (exitCode !== 0) {
        throw new Error(
          `FFmpeg gagal memproses video (kode keluar ${exitCode}). Pastikan format video valid.`
        );
      }

      const rawOutput = await adapter.readFile(outputPath);
      const outputBuffer = new Uint8Array(rawOutput);
      params.onProgress?.(100);

      return {
        blob: new Blob([outputBuffer], { type: "video/mp4" }),
        mimeType: "video/mp4",
        width: params.videoDim.width,
        height: params.videoDim.height,
      };
    } finally {
      this.activeAbortReject = null;
      if (this.adapter === adapter) {
        adapter.offProgress(progressHandler);
        await Promise.allSettled([
          adapter.deleteFile(inputPath),
          adapter.deleteFile(overlayPath),
          adapter.deleteFile(outputPath),
        ]);
      }
    }
  }
}

let singletonEngine: FfmpegVideoEngine | null = null;

export function getFfmpegVideoEngine(): FfmpegVideoEngine {
  if (!singletonEngine) {
    singletonEngine = new FfmpegVideoEngine();
  }
  return singletonEngine;
}

export async function readVideoMetadata(file: File): Promise<VideoMetadataSummary> {
  if (typeof document === "undefined") {
    throw new Error("Pembacaan metadata video hanya tersedia di browser.");
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () =>
        reject(new Error("Gagal membaca metadata file video di browser."));
      video.src = objectUrl;
    });

    return {
      fileSizeBytes: file.size,
      durationSeconds: Number.isFinite(video.duration) ? video.duration : 0,
      width: video.videoWidth || 1280,
      height: video.videoHeight || 720,
    };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

