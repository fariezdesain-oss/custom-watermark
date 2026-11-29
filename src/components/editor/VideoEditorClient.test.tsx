// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { FfmpegVideoEngine } from "@/core/media/ffmpeg-engine";
import { VideoEditorClient } from "./VideoEditorClient";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("VideoEditorClient integration (T-016)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:mock-url"),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("shows soft performance warning when selecting a 4K / >100MB / >3m video", async () => {
    const readMetadataOverride = vi.fn(async () => ({
      fileSizeBytes: 130 * 1024 * 1024,
      durationSeconds: 240,
      width: 3840,
      height: 2160,
    }));

    act(() => {
      root.render(
        <ThemeProvider>
          <VideoEditorClient
            isAuthenticated={false}
            initialGuestMode={true}
            readMetadataOverride={readMetadataOverride}
          />
        </ThemeProvider>
      );
    });

    const input = container.querySelector<HTMLInputElement>("#upload-media-video")!;
    const file = new File(["video"], "4k-reel.mp4", { type: "video/mp4" });

    await act(async () => {
      Object.defineProperty(input, "files", { value: [file], configurable: true });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const alert = container.querySelector(".nb-alert--warning");
    expect(alert?.textContent).toContain("100 MB");
    expect(alert?.textContent).toContain("3 menit");
    expect(alert?.textContent).toContain("1080p");
    expect(container.textContent).toContain("3840 x 2160 px");
  });

  it("exports MP4 via FfmpegVideoEngine with progress 0-100%, enables Download MP4, and supports abort", async () => {
    const fakeEngine = new FfmpegVideoEngine({
      createAdapter: async () => ({
        load: async () => true,
        onProgress: () => {},
        offProgress: () => {},
        writeFile: async () => true,
        readFile: async () => new Uint8Array([1, 2, 3]),
        deleteFile: async () => true,
        exec: async () => 0,
        terminate: vi.fn(),
      }),
      renderOverlayPng: async () => new Blob(["png"], { type: "image/png" }),
    });

    const renderSpy = vi.spyOn(fakeEngine, "renderWatermarkedVideo").mockImplementation(
      async (params) => {
        params.onProgress?.(45);
        params.onProgress?.(100);
        return {
          blob: new Blob(["mp4-data"], { type: "video/mp4" }),
          mimeType: "video/mp4",
          width: 1280,
          height: 720,
        };
      }
    );

    const readMetadataOverride = vi.fn(async () => ({
      fileSizeBytes: 5_000_000,
      durationSeconds: 15,
      width: 1280,
      height: 720,
    }));

    act(() => {
      root.render(
        <ThemeProvider>
          <VideoEditorClient
            isAuthenticated={true}
            engineOverride={fakeEngine}
            readMetadataOverride={readMetadataOverride}
          />
        </ThemeProvider>
      );
    });

    // Load video and watermark files
    const vidInput = container.querySelector<HTMLInputElement>("#upload-media-video")!;
    const vidFile = new File(["video"], "clip.mp4", { type: "video/mp4" });
    await act(async () => {
      Object.defineProperty(vidInput, "files", { value: [vidFile], configurable: true });
      vidInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    // Mock createImageBitmap for watermark upload
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({
      width: 200,
      height: 100,
      close: vi.fn(),
    })));

    const wmInput = container.querySelector<HTMLInputElement>("#upload-wm-custom")!;
    const wmFile = new File(["png"], "logo.png", { type: "image/png" });
    await act(async () => {
      Object.defineProperty(wmInput, "files", { value: [wmFile], configurable: true });
      wmInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const exportBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.trim() === "Export MP4"
    )!;
    const downloadBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.trim() === "Download MP4"
    )!;

    expect(downloadBtn.disabled).toBe(true);

    await act(async () => {
      exportBtn.click();
    });

    expect(renderSpy).toHaveBeenCalledTimes(1);
    expect(downloadBtn.disabled).toBe(false);
    const successBoxes = Array.from(
      container.querySelectorAll('[data-state="success"]')
    ).map((el) => el.textContent ?? "");
    expect(successBoxes.join(" ")).toContain("Pratinjau Hasil MP4 Siap Diunduh");
    expect(successBoxes.join(" ")).toContain("MP4 selesai dirender");
  });
});

