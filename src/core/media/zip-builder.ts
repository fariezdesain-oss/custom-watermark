/**
 * Minimal zero-dependency ZIP archive writer (STORE / method 0 with UTF-8 filenames and IEEE 802.3 CRC-32).
 * Designed for client-side batch image export where PNG/JPG/WebP assets are already compressed.
 */

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

const textEncoder = new TextEncoder();

/**
 * Computes standard IEEE 802.3 CRC-32 checksum over a byte array.
 */
export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosTimestamp(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

function toSafeEntryName(rawName: string, index: number): string {
  const trimmed = rawName.replace(/^[\\/]+/, "").replace(/\0/g, "").trim();
  return trimmed || `gambar-${index + 1}`;
}

/**
 * Packages raw byte entries into an uncompressed (STORE) ZIP archive Blob.
 */
export function createZipArchive(
  entries: readonly ZipEntryInput[],
  now: Date = new Date(),
): Blob {
  const { dosTime, dosDate } = getDosTimestamp(now);
  const localParts: Uint8Array<ArrayBuffer>[] = [];
  const centralParts: Uint8Array<ArrayBuffer>[] = [];

  let localOffset = 0;
  let centralSize = 0;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const safeName = toSafeEntryName(entry.name, i);
    const nameBytes = textEncoder.encode(safeName);
    const data = entry.data;
    const crc = computeCrc32(data);
    const size = data.byteLength;

    const localHeader = new Uint8Array(30 + nameBytes.byteLength);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true); // version needed: 2.0
    localView.setUint16(6, 0x0800, true); // UTF-8 filename flag
    localView.setUint16(8, 0, true); // compression method: 0 (STORE)
    localView.setUint16(10, dosTime, true);
    localView.setUint16(12, dosDate, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, size, true);
    localView.setUint32(22, size, true);
    localView.setUint16(26, nameBytes.byteLength, true);
    localView.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);

    const payloadCopy = new Uint8Array(size);
    payloadCopy.set(data);

    localParts.push(localHeader, payloadCopy);

    const centralHeader = new Uint8Array(46 + nameBytes.byteLength);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true); // version made by
    centralView.setUint16(6, 20, true); // version needed
    centralView.setUint16(8, 0x0800, true); // UTF-8 filename flag
    centralView.setUint16(10, 0, true); // compression method: 0 (STORE)
    centralView.setUint16(12, dosTime, true);
    centralView.setUint16(14, dosDate, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, size, true);
    centralView.setUint32(24, size, true);
    centralView.setUint16(28, nameBytes.byteLength, true);
    centralView.setUint16(30, 0, true); // extra length
    centralView.setUint16(32, 0, true); // comment length
    centralView.setUint16(34, 0, true); // disk number start
    centralView.setUint16(36, 0, true); // internal file attrs
    centralView.setUint32(38, 0, true); // external file attrs
    centralView.setUint32(42, localOffset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);

    localOffset += localHeader.byteLength + payloadCopy.byteLength;
    centralSize += centralHeader.byteLength;
  }

  const endRecord = new Uint8Array(22);
  const endView = new DataView(endRecord.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true); // disk number
  endView.setUint16(6, 0, true); // central dir disk
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, localOffset, true);
  endView.setUint16(20, 0, true); // comment length

  return new Blob([...localParts, ...centralParts, endRecord], {
    type: "application/zip",
  });
}

async function readBlobAsUint8Array(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  if (typeof FileReader !== "undefined") {
    return new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(new Uint8Array(reader.result));
        } else {
          reject(new Error("Gagal membaca byte blob untuk arsip ZIP."));
        }
      };
      reader.onerror = () => {
        reject(
          reader.error ?? new Error("Gagal membaca data blob untuk arsip ZIP."),
        );
      };
      reader.readAsArrayBuffer(blob);
    });
  }
  return new Uint8Array(await new Response(blob).arrayBuffer());
}

/**
 * Reads each Blob sequentially and builds a single client-side ZIP archive.
 */
export async function createZipArchiveFromBlobs(
  entries: ReadonlyArray<{ name: string; blob: Blob }>,
  now?: Date,
): Promise<Blob> {
  const byteEntries: ZipEntryInput[] = [];
  for (const entry of entries) {
    byteEntries.push({
      name: entry.name,
      data: await readBlobAsUint8Array(entry.blob),
    });
  }
  return createZipArchive(byteEntries, now);
}
