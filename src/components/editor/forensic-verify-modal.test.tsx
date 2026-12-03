// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { embedForensicWatermark } from "@/core/watermark/forensic-dct";
import {
  ForensicVerifyModal,
  scanImageFileForForensic,
} from "./ForensicVerifyModal";

function createTestImagePixels(width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const base = 110 + Math.round(20 * Math.sin(x / 17) * Math.cos(y / 19));
      rgba[idx] = base;
      rgba[idx + 1] = base;
      rgba[idx + 2] = base;
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

describe("ForensicVerifyModal & DCT verification scanner", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("extracts verified owner tag and protection level from watermarked image bytes", async () => {
    const width = 256;
    const height = 256;
    const rgba = createTestImagePixels(width, height);
    const ok = embedForensicWatermark(rgba, width, height, {
      ownerTag: "CREATOR1",
      protectionLevel: "anti-ai",
      timestampSec: 1_760_000_000,
    });
    expect(ok.embedded).toBe(true);
    expect(ok.ownerTag).toBe("CREATOR1");

    const file = new File([new Uint8Array([1, 2, 3])], "signed.png", {
      type: "image/png",
    });

    const spy = vi.spyOn(document, "createElement");
    spy.mockImplementation(((tagName: string) => {
      if (tagName === "canvas") {
        const fakeCanvas = {
          width: 0,
          height: 0,
          getContext: () => ({
            drawImage: vi.fn(),
            getImageData: () => ({ data: rgba, width, height }),
          }),
        };
        return fakeCanvas as unknown as HTMLCanvasElement;
      }
      return document.createElementNS("http://www.w3.org/1999/xhtml", tagName);
    }) as typeof document.createElement);

    const outcome = await scanImageFileForForensic(file, {
      decodeImage: async () => ({ width, height, close: vi.fn() }),
    });

    expect(outcome.result.detected).toBe(true);
    if (outcome.result.detected) {
      expect(outcome.result.ownerTag).toBe("CREATOR1");
      expect(outcome.result.protectionLevel).toBe("anti-ai");
      expect(outcome.result.confidencePercent).toBeGreaterThanOrEqual(80);
    }
  });

  it("reports negative verification on plain unwatermarked images", async () => {
    const width = 256;
    const height = 256;
    const rgba = createTestImagePixels(width, height);

    const file = new File([new Uint8Array([1, 2, 3])], "plain.jpg", {
      type: "image/jpeg",
    });

    const spy = vi.spyOn(document, "createElement");
    spy.mockImplementation(((tagName: string) => {
      if (tagName === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => ({
            drawImage: vi.fn(),
            getImageData: () => ({ data: rgba, width, height }),
          }),
        } as unknown as HTMLCanvasElement;
      }
      return document.createElementNS("http://www.w3.org/1999/xhtml", tagName);
    }) as typeof document.createElement);

    const outcome = await scanImageFileForForensic(file, {
      decodeImage: async () => ({ width, height, close: vi.fn() }),
    });
    expect(outcome.result.detected).toBe(false);
  });

  it("renders accessible modal UI without em dash and triggers close handler", async () => {
    const onClose = vi.fn();
    render(<ForensicVerifyModal open onClose={onClose} />);

    expect(screen.getByText("Verifikasi Sidik Jari Forensik")).toBeTruthy();
    expect(screen.getByText("Pilih Gambar untuk Dipindai")).toBeTruthy();
    expect(document.body.innerHTML).not.toContain("\u2014");

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
