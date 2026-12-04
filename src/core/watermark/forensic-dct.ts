import type { WatermarkProtectionLevel } from "@/core/domain/watermark-config";

export const FORENSIC_PAYLOAD_BYTES = 17;
export const FORENSIC_PAYLOAD_BITS = FORENSIC_PAYLOAD_BYTES * 8; // 136 bits

const MAGIC_0 = 0x57; // 'W'
const MAGIC_1 = 0x4d; // 'M'
const PAYLOAD_VERSION = 1;
const MIN_DIMENSION = 64;
const CANONICAL_DIM = 256;

const PROTECTION_CODE: Record<WatermarkProtectionLevel, number> = {
  standard: 0,
  "anti-ai": 1,
  max: 2,
};

const CODE_TO_PROTECTION: Record<number, WatermarkProtectionLevel> = {
  0: "standard",
  1: "anti-ai",
  2: "max",
};

const DELTA_BY_LEVEL: Record<WatermarkProtectionLevel, number> = {
  standard: 22,
  "anti-ai": 26,
  max: 32,
};

// Orthonormal 1D DCT-II basis rows for u=3 and u=4 (alpha = sqrt(2/8) = 0.5)
const COS_U3 = Array.from({ length: 8 }, (_, x) =>
  0.5 * Math.cos(((2 * x + 1) * 3 * Math.PI) / 16),
);
const COS_U4 = Array.from({ length: 8 }, (_, x) =>
  0.5 * Math.cos(((2 * x + 1) * 4 * Math.PI) / 16),
);

// Precompute 2D basis tiles B(3,4) and B(4,3)
const BASIS_34 = new Float64Array(64);
const BASIS_43 = new Float64Array(64);
for (let y = 0; y < 8; y += 1) {
  for (let x = 0; x < 8; x += 1) {
    const idx = y * 8 + x;
    BASIS_34[idx] = (COS_U3[y] ?? 0) * (COS_U4[x] ?? 0);
    BASIS_43[idx] = (COS_U4[y] ?? 0) * (COS_U3[x] ?? 0);
  }
}

export interface EmbedForensicOptions {
  ownerTag: string;
  protectionLevel?: WatermarkProtectionLevel;
  timestampSec?: number;
  resizeResistant?: boolean;
}

export interface EmbedForensicResult {
  embedded: boolean;
  ownerTag: string;
  blocksModified: number;
  resizeResistant?: boolean;
}

export type ExtractForensicResult =
  | {
      detected: true;
      ownerTag: string;
      timestampSec: number;
      createdAtIso: string;
      protectionLevel: WatermarkProtectionLevel;
      confidencePercent: number;
      blocksAnalyzed: number;
      resizeResistant?: boolean;
    }
  | {
      detected: false;
      blocksAnalyzed: number;
    };

/**
 * Normalizes an owner tag to up to 8 uppercase ASCII `[A-Z0-9_-]` characters.
 */
export function normalizeForensicOwnerTag(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 8);
  return cleaned || "STUDIO";
}

function crc16Ccitt(bytes: Uint8Array, length: number): number {
  let crc = 0xffff;
  for (let i = 0; i < length; i += 1) {
    crc ^= (bytes[i] ?? 0) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
}

export function encodeForensicPayload(
  ownerTag: string,
  protectionLevel: WatermarkProtectionLevel,
  timestampSec: number,
): Uint8Array {
  const buf = new Uint8Array(FORENSIC_PAYLOAD_BYTES);
  const tag = normalizeForensicOwnerTag(ownerTag).padEnd(8, " ");
  const safeTs = Math.max(0, Math.floor(timestampSec)) >>> 0;

  buf[0] = MAGIC_0;
  buf[1] = MAGIC_1;
  buf[2] = ((PAYLOAD_VERSION & 0x0f) << 4) | (PROTECTION_CODE[protectionLevel] & 0x0f);
  buf[3] = (safeTs >>> 24) & 0xff;
  buf[4] = (safeTs >>> 16) & 0xff;
  buf[5] = (safeTs >>> 8) & 0xff;
  buf[6] = safeTs & 0xff;

  for (let i = 0; i < 8; i += 1) {
    buf[7 + i] = tag.charCodeAt(i) & 0x7f;
  }

  const crc = crc16Ccitt(buf, 15);
  buf[15] = (crc >>> 8) & 0xff;
  buf[16] = crc & 0xff;
  return buf;
}

function blockBitIndex(bx: number, by: number, blocksX: number): number {
  return ((by * blocksX + bx) * 29) % FORENSIC_PAYLOAD_BITS;
}

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return Math.round(v);
}

function sampleLuminanceBilinear(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Float64Array {
  const out = new Float64Array(dstW * dstH);
  const maxSrcX = Math.max(0, srcW - 1);
  const maxSrcY = Math.max(0, srcH - 1);
  const denomX = Math.max(1, dstW - 1);
  const denomY = Math.max(1, dstH - 1);

  for (let dy = 0; dy < dstH; dy += 1) {
    const sy = (dy / denomY) * maxSrcY;
    const y0 = Math.floor(sy);
    const y1 = Math.min(maxSrcY, y0 + 1);
    const fy = sy - y0;

    for (let dx = 0; dx < dstW; dx += 1) {
      const sx = (dx / denomX) * maxSrcX;
      const x0 = Math.floor(sx);
      const x1 = Math.min(maxSrcX, x0 + 1);
      const fx = sx - x0;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const l00 = 0.299 * (rgba[i00] ?? 0) + 0.587 * (rgba[i00 + 1] ?? 0) + 0.114 * (rgba[i00 + 2] ?? 0);
      const l10 = 0.299 * (rgba[i10] ?? 0) + 0.587 * (rgba[i10 + 1] ?? 0) + 0.114 * (rgba[i10 + 2] ?? 0);
      const l01 = 0.299 * (rgba[i01] ?? 0) + 0.587 * (rgba[i01 + 1] ?? 0) + 0.114 * (rgba[i01 + 2] ?? 0);
      const l11 = 0.299 * (rgba[i11] ?? 0) + 0.587 * (rgba[i11 + 1] ?? 0) + 0.114 * (rgba[i11 + 2] ?? 0);

      const top = l00 + (l10 - l00) * fx;
      const bot = l01 + (l11 - l01) * fx;
      out[dy * dstW + dx] = top + (bot - top) * fy;
    }
  }
  return out;
}

function projectCanonicalDeltaToRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  dYGrid: Float64Array,
  gridW: number,
  gridH: number,
): void {
  const denomX = Math.max(1, width - 1);
  const denomY = Math.max(1, height - 1);
  const maxGX = gridW - 1;
  const maxGY = gridH - 1;

  for (let y = 0; y < height; y += 1) {
    const gy = (y / denomY) * maxGY;
    const y0 = Math.floor(gy);
    const y1 = Math.min(maxGY, y0 + 1);
    const fy = gy - y0;

    for (let x = 0; x < width; x += 1) {
      const gx = (x / denomX) * maxGX;
      const x0 = Math.floor(gx);
      const x1 = Math.min(maxGX, x0 + 1);
      const fx = gx - x0;

      const d00 = dYGrid[y0 * gridW + x0] ?? 0;
      const d10 = dYGrid[y0 * gridW + x1] ?? 0;
      const d01 = dYGrid[y1 * gridW + x0] ?? 0;
      const d11 = dYGrid[y1 * gridW + x1] ?? 0;

      const top = d00 + (d10 - d00) * fx;
      const bot = d01 + (d11 - d01) * fx;
      const dY = top + (bot - top) * fy;
      if (Math.abs(dY) < 0.05) continue;

      const p = (y * width + x) * 4;
      rgba[p] = clampByte((rgba[p] ?? 0) + dY);
      rgba[p + 1] = clampByte((rgba[p + 1] ?? 0) + dY);
      rgba[p + 2] = clampByte((rgba[p + 2] ?? 0) + dY);
    }
  }
}

function embedIntoCanonicalGrid(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  payload: Uint8Array,
  delta: number,
): number {
  const lumGrid = sampleLuminanceBilinear(
    rgba,
    width,
    height,
    CANONICAL_DIM,
    CANONICAL_DIM,
  );
  const dYGrid = new Float64Array(CANONICAL_DIM * CANONICAL_DIM);
  const blocksX = CANONICAL_DIM / 8;
  const blocksY = CANONICAL_DIM / 8;
  const canonicalDelta = Math.round(delta * 1.35);
  let blocksModified = 0;

  for (let by = 0; by < blocksY; by += 1) {
    for (let bx = 0; bx < blocksX; bx += 1) {
      const bitIdx = blockBitIndex(bx, by, blocksX);
      const byteIdx = bitIdx >> 3;
      const bitPos = 7 - (bitIdx & 7);
      const bit = ((payload[byteIdx] ?? 0) >> bitPos) & 1;

      let coeff34 = 0;
      let coeff43 = 0;

      for (let py = 0; py < 8; py += 1) {
        const rowOffset = (by * 8 + py) * CANONICAL_DIM + bx * 8;
        for (let px = 0; px < 8; px += 1) {
          const lum = lumGrid[rowOffset + px] ?? 0;
          const k = py * 8 + px;
          coeff34 += lum * (BASIS_34[k] ?? 0);
          coeff43 += lum * (BASIS_43[k] ?? 0);
        }
      }

      const diff = coeff34 - coeff43;
      const targetAdj =
        bit === 1
          ? diff < canonicalDelta
            ? (canonicalDelta - diff) * 0.5
            : 0
          : diff > -canonicalDelta
            ? (-canonicalDelta - diff) * 0.5
            : 0;

      if (Math.abs(targetAdj) < 1e-6) {
        continue;
      }

      for (let py = 0; py < 8; py += 1) {
        const rowOffset = (by * 8 + py) * CANONICAL_DIM + bx * 8;
        for (let px = 0; px < 8; px += 1) {
          const k = py * 8 + px;
          dYGrid[rowOffset + px] =
            targetAdj * ((BASIS_34[k] ?? 0) - (BASIS_43[k] ?? 0));
        }
      }
      blocksModified += 1;
    }
  }

  projectCanonicalDeltaToRgba(
    rgba,
    width,
    height,
    dYGrid,
    CANONICAL_DIM,
    CANONICAL_DIM,
  );
  return blocksModified;
}

/**
 * Embeds a 136-bit CRC-verified ownership fingerprint into 8x8 luminance DCT mid-frequencies.
 * When `resizeResistant` is true (default for `max`), embeds onto a normalized 256x256 canonical lattice
 * so the payload survives image resizing. Mutates `rgba` in place when dimensions are >= 64x64.
 */
export function embedForensicWatermark(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: EmbedForensicOptions,
): EmbedForensicResult {
  const normalizedTag = normalizeForensicOwnerTag(options.ownerTag);
  const level = options.protectionLevel ?? "anti-ai";
  const resizeResistant = options.resizeResistant ?? level === "max";
  if (width < MIN_DIMENSION || height < MIN_DIMENSION || rgba.length < width * height * 4) {
    return {
      embedded: false,
      ownerTag: normalizedTag,
      blocksModified: 0,
      resizeResistant,
    };
  }

  const ts = options.timestampSec ?? Math.floor(Date.now() / 1000);
  const payload = encodeForensicPayload(normalizedTag, level, ts);
  const delta = DELTA_BY_LEVEL[level];

  if (resizeResistant) {
    const blocksModified = embedIntoCanonicalGrid(
      rgba,
      width,
      height,
      payload,
      delta,
    );
    return {
      embedded: true,
      ownerTag: normalizedTag,
      blocksModified,
      resizeResistant: true,
    };
  }

  const blocksX = Math.floor(width / 8);
  const blocksY = Math.floor(height / 8);
  let blocksModified = 0;

  for (let by = 0; by < blocksY; by += 1) {
    for (let bx = 0; bx < blocksX; bx += 1) {
      const bitIdx = blockBitIndex(bx, by, blocksX);
      const byteIdx = bitIdx >> 3;
      const bitPos = 7 - (bitIdx & 7);
      const bit = ((payload[byteIdx] ?? 0) >> bitPos) & 1;

      let coeff34 = 0;
      let coeff43 = 0;

      for (let py = 0; py < 8; py += 1) {
        const rowOffset = ((by * 8 + py) * width + bx * 8) * 4;
        for (let px = 0; px < 8; px += 1) {
          const p = rowOffset + px * 4;
          const lum =
            0.299 * (rgba[p] ?? 0) +
            0.587 * (rgba[p + 1] ?? 0) +
            0.114 * (rgba[p + 2] ?? 0);
          const k = py * 8 + px;
          coeff34 += lum * (BASIS_34[k] ?? 0);
          coeff43 += lum * (BASIS_43[k] ?? 0);
        }
      }

      const diff = coeff34 - coeff43;
      const targetAdj =
        bit === 1
          ? diff < delta
            ? (delta - diff) * 0.5
            : 0
          : diff > -delta
            ? (-delta - diff) * 0.5
            : 0;

      if (Math.abs(targetAdj) < 1e-6) {
        continue;
      }

      for (let py = 0; py < 8; py += 1) {
        const rowOffset = ((by * 8 + py) * width + bx * 8) * 4;
        for (let px = 0; px < 8; px += 1) {
          const k = py * 8 + px;
          const dY = targetAdj * ((BASIS_34[k] ?? 0) - (BASIS_43[k] ?? 0));
          const p = rowOffset + px * 4;
          rgba[p] = clampByte((rgba[p] ?? 0) + dY);
          rgba[p + 1] = clampByte((rgba[p + 1] ?? 0) + dY);
          rgba[p + 2] = clampByte((rgba[p + 2] ?? 0) + dY);
        }
      }
      blocksModified += 1;
    }
  }

  return {
    embedded: true,
    ownerTag: normalizedTag,
    blocksModified,
    resizeResistant: false,
  };
}

function decodeSumDiffPayload(
  sumDiff: Float64Array,
  counts: Uint32Array,
  blocksAnalyzed: number,
  resizeResistant: boolean,
): ExtractForensicResult {
  const decoded = new Uint8Array(FORENSIC_PAYLOAD_BYTES);
  let strongBits = 0;
  for (let bitIdx = 0; bitIdx < FORENSIC_PAYLOAD_BITS; bitIdx += 1) {
    const count = counts[bitIdx] ?? 0;
    const avg = count > 0 ? (sumDiff[bitIdx] ?? 0) / count : 0;
    const bit = avg >= 0 ? 1 : 0;
    if (Math.abs(avg) >= 1.5) {
      strongBits += 1;
    }
    if (bit === 1) {
      decoded[bitIdx >> 3] = (decoded[bitIdx >> 3] ?? 0) | (1 << (7 - (bitIdx & 7)));
    }
  }

  if (decoded[0] !== MAGIC_0 || decoded[1] !== MAGIC_1) {
    return { detected: false, blocksAnalyzed };
  }

  const versionAndLevel = decoded[2] ?? 0;
  const version = (versionAndLevel >> 4) & 0x0f;
  const levelCode = versionAndLevel & 0x0f;
  const protectionLevel = CODE_TO_PROTECTION[levelCode];
  if (version !== PAYLOAD_VERSION || !protectionLevel) {
    return { detected: false, blocksAnalyzed };
  }

  const expectedCrc = crc16Ccitt(decoded, 15);
  const actualCrc = (((decoded[15] ?? 0) << 8) | (decoded[16] ?? 0)) >>> 0;
  if (expectedCrc !== actualCrc) {
    return { detected: false, blocksAnalyzed };
  }

  const timestampSec =
    (((decoded[3] ?? 0) << 24) |
      ((decoded[4] ?? 0) << 16) |
      ((decoded[5] ?? 0) << 8) |
      (decoded[6] ?? 0)) >>>
    0;

  let rawTag = "";
  for (let i = 0; i < 8; i += 1) {
    rawTag += String.fromCharCode(decoded[7 + i] ?? 32);
  }
  const ownerTag = rawTag.trim();
  const confidencePercent = Math.min(
    100,
    Math.max(55, Math.round(50 + (strongBits / FORENSIC_PAYLOAD_BITS) * 50)),
  );

  return {
    detected: true,
    ownerTag: ownerTag || "STUDIO",
    timestampSec,
    createdAtIso: new Date(timestampSec * 1000).toISOString(),
    protectionLevel,
    confidencePercent,
    blocksAnalyzed,
    resizeResistant,
  };
}

function extractFromCanonicalGrid(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): ExtractForensicResult {
  const lumGrid = sampleLuminanceBilinear(
    rgba,
    width,
    height,
    CANONICAL_DIM,
    CANONICAL_DIM,
  );
  const blocksX = CANONICAL_DIM / 8;
  const blocksY = CANONICAL_DIM / 8;
  const blocksAnalyzed = blocksX * blocksY;
  const sumDiff = new Float64Array(FORENSIC_PAYLOAD_BITS);
  const counts = new Uint32Array(FORENSIC_PAYLOAD_BITS);

  for (let by = 0; by < blocksY; by += 1) {
    for (let bx = 0; bx < blocksX; bx += 1) {
      let coeff34 = 0;
      let coeff43 = 0;

      for (let py = 0; py < 8; py += 1) {
        const rowOffset = (by * 8 + py) * CANONICAL_DIM + bx * 8;
        for (let px = 0; px < 8; px += 1) {
          const lum = lumGrid[rowOffset + px] ?? 0;
          const k = py * 8 + px;
          coeff34 += lum * (BASIS_34[k] ?? 0);
          coeff43 += lum * (BASIS_43[k] ?? 0);
        }
      }

      const bitIdx = blockBitIndex(bx, by, blocksX);
      sumDiff[bitIdx] = (sumDiff[bitIdx] ?? 0) + (coeff34 - coeff43);
      counts[bitIdx] = (counts[bitIdx] ?? 0) + 1;
    }
  }

  return decodeSumDiffPayload(sumDiff, counts, blocksAnalyzed, true);
}

/**
 * Extracts and CRC-validates an embedded 8x8 block-DCT forensic watermark from RGBA pixel data.
 * Checks both native pixel blocks and the resize-resistant 256x256 canonical lattice.
 */
export function extractForensicWatermark(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): ExtractForensicResult {
  if (width < MIN_DIMENSION || height < MIN_DIMENSION || rgba.length < width * height * 4) {
    return { detected: false, blocksAnalyzed: 0 };
  }

  const blocksX = Math.floor(width / 8);
  const blocksY = Math.floor(height / 8);
  const blocksAnalyzed = blocksX * blocksY;
  const sumDiff = new Float64Array(FORENSIC_PAYLOAD_BITS);
  const counts = new Uint32Array(FORENSIC_PAYLOAD_BITS);

  for (let by = 0; by < blocksY; by += 1) {
    for (let bx = 0; bx < blocksX; bx += 1) {
      let coeff34 = 0;
      let coeff43 = 0;

      for (let py = 0; py < 8; py += 1) {
        const rowOffset = ((by * 8 + py) * width + bx * 8) * 4;
        for (let px = 0; px < 8; px += 1) {
          const p = rowOffset + px * 4;
          const lum =
            0.299 * (rgba[p] ?? 0) +
            0.587 * (rgba[p + 1] ?? 0) +
            0.114 * (rgba[p + 2] ?? 0);
          const k = py * 8 + px;
          coeff34 += lum * (BASIS_34[k] ?? 0);
          coeff43 += lum * (BASIS_43[k] ?? 0);
        }
      }

      const bitIdx = blockBitIndex(bx, by, blocksX);
      sumDiff[bitIdx] = (sumDiff[bitIdx] ?? 0) + (coeff34 - coeff43);
      counts[bitIdx] = (counts[bitIdx] ?? 0) + 1;
    }
  }

  const nativeResult = decodeSumDiffPayload(sumDiff, counts, blocksAnalyzed, false);
  if (nativeResult.detected) {
    return nativeResult;
  }

  const canonicalResult = extractFromCanonicalGrid(rgba, width, height);
  if (canonicalResult.detected) {
    return canonicalResult;
  }

  return { detected: false, blocksAnalyzed };
}
