import { describe, expect, it } from "vitest";
import {
  embedForensicWatermark,
  extractForensicWatermark,
  normalizeForensicOwnerTag,
} from "./forensic-dct";

function createTexturedRgba(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const base = 110 + Math.round(45 * Math.sin(x * 0.13) * Math.cos(y * 0.11));
      data[idx] = Math.max(20, Math.min(235, base + (x % 19)));
      data[idx + 1] = Math.max(20, Math.min(235, base + (y % 17)));
      data[idx + 2] = Math.max(20, Math.min(235, base + ((x + y) % 23)));
      data[idx + 3] = 255;
    }
  }
  return data;
}

describe("Forensic 8x8 Block-DCT Watermark", () => {
  it("normalizes owner tags safely and ignores undersized buffers", () => {
    expect(normalizeForensicOwnerTag("rina studio!")).toBe("RINASTUD");
    expect(normalizeForensicOwnerTag("###")).toBe("STUDIO");

    const tiny = new Uint8ClampedArray(32 * 32 * 4);
    const embedTiny = embedForensicWatermark(tiny, 32, 32, { ownerTag: "RINA" });
    expect(embedTiny.embedded).toBe(false);
    expect(extractForensicWatermark(tiny, 32, 32)).toEqual({
      detected: false,
      blocksAnalyzed: 0,
    });
  });

  it("embeds and extracts CRC-verified payload cleanly on 256x256 image", () => {
    const width = 256;
    const height = 256;
    const rgba = createTexturedRgba(width, height);
    const ts = 1_796_320_000;

    const embedRes = embedForensicWatermark(rgba, width, height, {
      ownerTag: "Rina01",
      protectionLevel: "anti-ai",
      timestampSec: ts,
    });
    expect(embedRes.embedded).toBe(true);
    expect(embedRes.ownerTag).toBe("RINA01");
    expect(embedRes.blocksModified).toBeGreaterThan(0);

    const extracted = extractForensicWatermark(rgba, width, height);
    expect(extracted.detected).toBe(true);
    if (extracted.detected) {
      expect(extracted.ownerTag).toBe("RINA01");
      expect(extracted.timestampSec).toBe(ts);
      expect(extracted.protectionLevel).toBe("anti-ai");
      expect(extracted.confidencePercent).toBeGreaterThanOrEqual(85);
      expect(extracted.blocksAnalyzed).toBe(1024);
    }
  });

  it("survives 35% area erasure (simulating AI inpainting over visible watermark)", () => {
    const width = 256;
    const height = 256;
    const rgba = createTexturedRgba(width, height);

    embedForensicWatermark(rgba, width, height, {
      ownerTag: "KIRA99",
      protectionLevel: "max",
      timestampSec: 1_796_321_000,
    });

    // Overwrite 35% of image rows completely with flat painted RGB values
    const eraseHeight = Math.floor(height * 0.35);
    for (let y = 0; y < eraseHeight; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = (y * width + x) * 4;
        rgba[idx] = 200;
        rgba[idx + 1] = 180;
        rgba[idx + 2] = 170;
      }
    }

    const extracted = extractForensicWatermark(rgba, width, height);
    expect(extracted.detected).toBe(true);
    if (extracted.detected) {
      expect(extracted.ownerTag).toBe("KIRA99");
      expect(extracted.protectionLevel).toBe("max");
    }
  });

  it("survives +-6 quantization noise (simulating lossy JPG/WebP re-compression)", () => {
    const width = 256;
    const height = 256;
    const rgba = createTexturedRgba(width, height);

    embedForensicWatermark(rgba, width, height, {
      ownerTag: "MALADEWA",
      protectionLevel: "max",
      timestampSec: 1_796_322_000,
    });

    for (let i = 0; i < rgba.length; i += 4) {
      const noise = ((i / 4) % 13) - 6; // deterministic [-6..+6]
      rgba[i] = Math.max(0, Math.min(255, (rgba[i] ?? 0) + noise));
      rgba[i + 1] = Math.max(0, Math.min(255, (rgba[i + 1] ?? 0) - noise));
      rgba[i + 2] = Math.max(0, Math.min(255, (rgba[i + 2] ?? 0) + Math.trunc(noise / 2)));
    }

    const extracted = extractForensicWatermark(rgba, width, height);
    expect(extracted.detected).toBe(true);
    if (extracted.detected) {
      expect(extracted.ownerTag).toBe("MALADEWA");
    }
  });

  it("returns detected: false on clean unwatermarked images", () => {
    const rgba = createTexturedRgba(256, 256);
    const extracted = extractForensicWatermark(rgba, 256, 256);
    expect(extracted).toEqual({
      detected: false,
      blocksAnalyzed: 1024,
    });
  });

  it("survives downscale and upscale resizing when resizeResistant canonical DCT is enabled", () => {
    const bilinearResize = (
      src: Uint8ClampedArray,
      sw: number,
      sh: number,
      dw: number,
      dh: number,
    ): Uint8ClampedArray => {
      const dst = new Uint8ClampedArray(dw * dh * 4);
      for (let dy = 0; dy < dh; dy += 1) {
        const sy = (dy / Math.max(1, dh - 1)) * Math.max(0, sh - 1);
        const y0 = Math.floor(sy);
        const y1 = Math.min(sh - 1, y0 + 1);
        const fy = sy - y0;
        for (let dx = 0; dx < dw; dx += 1) {
          const sx = (dx / Math.max(1, dw - 1)) * Math.max(0, sw - 1);
          const x0 = Math.floor(sx);
          const x1 = Math.min(sw - 1, x0 + 1);
          const fx = sx - x0;
          const outIdx = (dy * dw + dx) * 4;
          for (let c = 0; c < 3; c += 1) {
            const p00 = src[(y0 * sw + x0) * 4 + c] ?? 0;
            const p10 = src[(y0 * sw + x1) * 4 + c] ?? 0;
            const p01 = src[(y1 * sw + x0) * 4 + c] ?? 0;
            const p11 = src[(y1 * sw + x1) * 4 + c] ?? 0;
            const top = p00 + (p10 - p00) * fx;
            const bot = p01 + (p11 - p01) * fx;
            dst[outIdx + c] = Math.round(top + (bot - top) * fy);
          }
          dst[outIdx + 3] = 255;
        }
      }
      return dst;
    };

    const srcW = 640;
    const srcH = 400;
    const rgba = createTexturedRgba(srcW, srcH);
    const embedRes = embedForensicWatermark(rgba, srcW, srcH, {
      ownerTag: "RESIZE01",
      protectionLevel: "max",
      timestampSec: 1_796_325_000,
      resizeResistant: true,
    });
    expect(embedRes.embedded).toBe(true);

    const downscaled = bilinearResize(rgba, srcW, srcH, 480, 300);
    const fromDown = extractForensicWatermark(downscaled, 480, 300);
    expect(fromDown.detected).toBe(true);
    if (fromDown.detected) {
      expect(fromDown.ownerTag).toBe("RESIZE01");
      expect(fromDown.protectionLevel).toBe("max");
      expect(fromDown.resizeResistant).toBe(true);
    }

    const upscaled = bilinearResize(rgba, srcW, srcH, 900, 562);
    const fromUp = extractForensicWatermark(upscaled, 900, 562);
    expect(fromUp.detected).toBe(true);
    if (fromUp.detected) {
      expect(fromUp.ownerTag).toBe("RESIZE01");
      expect(fromUp.resizeResistant).toBe(true);
    }

    // Also verify survival when 30% of the downscaled image is overwritten by AI inpainting
    const downErased = new Uint8ClampedArray(downscaled);
    for (let y = 0; y < Math.floor(300 * 0.3); y += 1) {
      for (let x = 0; x < 480; x += 1) {
        const p = (y * 480 + x) * 4;
        downErased[p] = 210;
        downErased[p + 1] = 205;
        downErased[p + 2] = 200;
      }
    }
    const fromDownErased = extractForensicWatermark(downErased, 480, 300);
    expect(fromDownErased.detected).toBe(true);
    if (fromDownErased.detected) {
      expect(fromDownErased.ownerTag).toBe("RESIZE01");
      expect(fromDownErased.resizeResistant).toBe(true);
    }
  });
});
