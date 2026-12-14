import { describe, expect, it } from "vitest";
import {
  computeCrc32,
  createZipArchive,
  createZipArchiveFromBlobs,
} from "./zip-builder";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function parseStoreZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries: Array<{
    name: string;
    crc32: number;
    data: Uint8Array;
  }> = [];

  let offset = 0;
  while (offset + 4 <= bytes.byteLength) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;

    const method = view.getUint16(offset + 8, true);
    const crc32 = view.getUint32(offset + 14, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const uncompressedSize = view.getUint32(offset + 22, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);

    expect(method).toBe(0);
    expect(compressedSize).toBe(uncompressedSize);

    const nameStart = offset + 30;
    const nameBytes = bytes.slice(nameStart, nameStart + nameLength);
    const dataStart = nameStart + nameLength + extraLength;
    const data = bytes.slice(dataStart, dataStart + compressedSize);

    entries.push({
      name: textDecoder.decode(nameBytes),
      crc32,
      data,
    });

    offset = dataStart + compressedSize;
  }

  return { entries, centralOffset: offset };
}

describe("zip-builder", () => {
  it("computes standard IEEE 802.3 CRC-32 checksum", () => {
    expect(computeCrc32(textEncoder.encode("123456789"))).toBe(0xcbf43926);
    expect(computeCrc32(new Uint8Array())).toBe(0x00000000);
  });

  it("packages multiple files including UTF-8 filenames into a valid STORE ZIP archive", async () => {
    const fileA = textEncoder.encode("PNG-DATA-ONE");
    const fileB = textEncoder.encode("WEBP-DATA-TWO-LONGER");
    const fileC = textEncoder.encode("JPG-DATA-THREE");

    const archive = createZipArchive(
      [
        { name: "foto-satu-watermarked.png", data: fileA },
        { name: "katalog-🌸-watermarked.webp", data: fileB },
        { name: "produk-3-watermarked.jpg", data: fileC },
      ],
      new Date("2026-12-15T00:00:00Z"),
    );

    expect(archive.type).toBe("application/zip");
    const bytes = new Uint8Array(await archive.arrayBuffer());
    const view = new DataView(bytes.buffer);

    const { entries, centralOffset } = parseStoreZip(bytes);
    expect(entries).toHaveLength(3);
    expect(entries.map((e) => e.name)).toEqual([
      "foto-satu-watermarked.png",
      "katalog-🌸-watermarked.webp",
      "produk-3-watermarked.jpg",
    ]);
    expect(entries[0]?.data).toEqual(fileA);
    expect(entries[1]?.data).toEqual(fileB);
    expect(entries[2]?.data).toEqual(fileC);
    expect(entries[0]?.crc32).toBe(computeCrc32(fileA));

    // Verify Central Directory signature and End of Central Directory signature
    expect(view.getUint32(centralOffset, true)).toBe(0x02014b50);
    const eocdOffset = bytes.byteLength - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 8, true)).toBe(3);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(3);
  });

  it("builds a ZIP archive directly from Blobs", async () => {
    const blobZip = await createZipArchiveFromBlobs([
      { name: "a.png", blob: new Blob(["alpha"], { type: "image/png" }) },
      { name: "b.png", blob: new Blob(["beta"], { type: "image/png" }) },
    ]);

    const bytes = new Uint8Array(await blobZip.arrayBuffer());
    const { entries } = parseStoreZip(bytes);
    expect(entries).toHaveLength(2);
    expect(textDecoder.decode(entries[0]!.data)).toBe("alpha");
    expect(textDecoder.decode(entries[1]!.data)).toBe("beta");
  });
});
