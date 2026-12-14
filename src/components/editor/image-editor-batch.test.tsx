// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as canvasEngine from "@/core/media/canvas-engine";
import * as rasterizer from "@/core/watermark/rasterizer";
import * as mediaDimensions from "@/lib/media-dimensions";
import { ImageEditorWorkspace } from "./ImageEditorWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/editor",
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("ImageEditorWorkspace multi-image queue & batch export", () => {
  let urlCounter = 0;

  beforeEach(() => {
    urlCounter = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            items: [],
            usage: {
              used_bytes: 0,
              storage_quota_bytes: 262_144_000,
              preset_count: 0,
              max_presets: 20,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );
    URL.createObjectURL = vi.fn(() => `blob:mock-${++urlCounter}`);
    URL.revokeObjectURL = vi.fn();

    vi.spyOn(mediaDimensions, "readImageBlobDimensions").mockImplementation(
      async (blob) => {
        const f = blob as File;
        if (f.name.includes("dua")) return { width: 1200, height: 900 };
        if (f.name.includes("tiga")) return { width: 1080, height: 1350 };
        return { width: 1600, height: 900 };
      },
    );

    vi.spyOn(rasterizer, "rasterizeTextWatermark").mockResolvedValue({
      blob: new Blob(["wm-png"], { type: "image/png" }),
      width: 500,
      height: 160,
      name: "Tulisan: Studio",
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uploads multiple images, switches active preview, exports all uploaded images individually, and supports ZIP mode", async () => {
    const renderSpy = vi
      .spyOn(canvasEngine, "renderWatermarkedImage")
      .mockImplementation(async (src, _wm, config) => {
        const f = src as File;
        return {
          outputBlob: new Blob([`watermarked:${f.name}`], {
            type: "image/png",
          }),
          thumbnailBlob: new Blob(["thumb"], { type: "image/webp" }),
          mimeType: "image/png",
          format: config.imageFormat,
          width: 1600,
          height: 900,
        };
      });

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    render(<ImageEditorWorkspace />);

    const sourceInput = screen.getByLabelText(
      /Upload file gambar sumber/i,
    ) as HTMLInputElement;
    expect(sourceInput.multiple).toBe(true);

    const file1 = new File(["img1"], "foto-satu.jpg", { type: "image/jpeg" });
    const file2 = new File(["img2"], "foto-dua.png", { type: "image/png" });
    const file3 = new File(["img3"], "foto-tiga.webp", { type: "image/webp" });

    fireEvent.change(sourceInput, {
      target: { files: [file1, file2, file3] },
    });

    await waitFor(() => {
      expect(screen.getByText(/Antrean Gambar \(3 foto\)/i)).toBeTruthy();
      expect(screen.getByText("Batch Aktif")).toBeTruthy();
      expect(
        screen.getByText("Export & Download 3 Gambar"),
      ).toBeTruthy();
    });

    // Switch preview to second image
    fireEvent.click(
      screen.getByRole("button", { name: /Pratinjau gambar 2: foto-dua\.png/i }),
    );
    expect(screen.getByAltText("Pratinjau foto-dua.png")).toBeTruthy();

    // Apply text watermark
    fireEvent.click(screen.getByRole("button", { name: /Sumber watermark/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Buat Tulisan/i }));
    fireEvent.click(screen.getByText("Terapkan Tulisan").closest("sakuga-button")!);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Sumber watermark: Tulisan/i }),
      ).toBeTruthy();
    });

    // Export all 3 images in default individual mode
    const exportBtn = screen
      .getByText("Export & Download 3 Gambar")
      .closest("sakuga-button")!;
    fireEvent.click(exportBtn);

    await waitFor(
      () => {
        expect(renderSpy).toHaveBeenCalledTimes(3);
        expect(anchorClickSpy).toHaveBeenCalledTimes(3);
        expect(
          screen.getByText(/Export 3 gambar PNG selesai/i),
        ).toBeTruthy();
      },
      { timeout: 4000 },
    );

    // Switch to ZIP mode and re-export
    fireEvent.click(screen.getByRole("button", { name: /1 Arsip ZIP/i }));
    const exportZipBtn = screen
      .getByText("Export & Download 3 Gambar (ZIP)")
      .closest("sakuga-button")!;
    fireEvent.click(exportZipBtn);

    await waitFor(
      () => {
        expect(renderSpy).toHaveBeenCalledTimes(6);
        // 3 individual clicks + 1 ZIP click = 4 anchor clicks total
        expect(anchorClickSpy).toHaveBeenCalledTimes(4);
        expect(
          screen.getByText(/dikemas dalam 1 file ZIP/i),
        ).toBeTruthy();
      },
      { timeout: 4000 },
    );

    // Remove 1 image -> 2 remain
    fireEvent.click(
      screen.getByRole("button", { name: "Hapus foto-dua.png" }),
    );
    await waitFor(() => {
      expect(screen.getByText(/Antrean Gambar \(2 foto\)/i)).toBeTruthy();
    });

    // Clear all -> back to empty state
    fireEvent.click(screen.getByRole("button", { name: /Hapus Semua/i }));
    await waitFor(() => {
      expect(screen.queryByLabelText("Antrean gambar sumber")).toBeNull();
      expect(screen.getByText("Pilih Gambar")).toBeTruthy();
      expect(screen.getByText("Export & Download Gambar")).toBeTruthy();
    });

    anchorClickSpy.mockRestore();
  }, 15_000);
});
