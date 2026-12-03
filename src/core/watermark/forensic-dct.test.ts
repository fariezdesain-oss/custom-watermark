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
});
