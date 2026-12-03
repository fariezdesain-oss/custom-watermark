/**
 * Reads natural pixel dimensions of a client-side image Blob without uploading to a server.
 */
export async function readImageBlobDimensions(
  blob: Blob,
): Promise<{ width: number; height: number }> {
  let dims: { width: number; height: number };
  if (typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(blob);
    dims = { width: bmp.width, height: bmp.height };
    bmp.close();
  } else {
    dims = await new Promise<{ width: number; height: number }>(
      (resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(blob);
        img.onload = () => {
          URL.revokeObjectURL(url);
          resolve({ width: img.naturalWidth, height: img.naturalHeight });
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("Gagal membaca dimensi gambar."));
        };
        img.src = url;
      },
    );
  }
  if (dims.width <= 0 || dims.height <= 0) {
    throw new Error("Dimensi gambar tidak valid (0x0).");
  }
  return dims;
}

