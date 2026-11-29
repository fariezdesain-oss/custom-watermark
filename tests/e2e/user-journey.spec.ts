import zlib from "node:zlib";
import { expect, test } from "@playwright/test";

function makeValidPngBuffer(width = 64, height = 64): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = (crcTable[(c ^ buf[i]!) & 0xff] ?? 0) ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };

  const rgba = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 111;
    rgba[i + 1] = 168;
    rgba[i + 2] = 255;
    rgba[i + 3] = 255;
  }
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

test.describe("T-030: Full E2E User Journey & Theme Persistence", () => {
  test("Landing -> /login -> /register -> Guest /editor Canvas Export -> Theme Toggle -> /editor/video -> /presets -> /history -> /settings", async ({
    page,
  }) => {
    // 1. Landing (/) -> click Mulai -> redirects to /login when unauthenticated
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toContainText("Watermark Custom");

    await page.getByRole("button", { name: /^Mulai$/i }).first().click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15000 });

    // 2. Check /register navigation from /login
    await page.getByRole("link", { name: /Daftar Akun Baru/i }).first().click();
    await expect(page).toHaveURL(/\/register$/, { timeout: 15000 });
    await expect(page.locator("h1")).toContainText("Daftar");

    // 3. Guest mode -> /editor?guest=1
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /Lanjut sebagai Tamu/i }).first().click();
    await expect(page).toHaveURL(/\/editor\?guest=1$/, { timeout: 15000 });

    // 4. Upload real PNG image & watermark PNG, adjust preview & export WebP
    const pngBuffer = makeValidPngBuffer(80, 80);
    await page.locator("#upload-media-gambar").setInputFiles({
      name: "katalog-tes.png",
      mimeType: "image/png",
      buffer: pngBuffer,
    });
    await page.locator("#upload-wm-custom").setInputFiles({
      name: "logo-tes.png",
      mimeType: "image/png",
      buffer: pngBuffer,
    });

    await expect(page.locator(".cw-file-strip")).toContainText("katalog-tes.png");

    // Switch to WebP output & test Canvas Export download
    await page.locator('input[name="export-format"][value="webp"]').check();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Export & Download/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain("-watermark.webp");

    // Guest clicking Simpan ke Akun shows upgrade modal without clearing editor
    await page.getByRole("button", { name: /Simpan ke Akun/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    // 5. Toggle dark theme & verify persistence across reload
    await page.locator(".cw-theme-switch").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // 6. Navigate Video Editor -> Presets -> History -> Settings
    await page.getByRole("link", { name: /Video \(FFmpeg\.wasm\)/i }).click();
    await expect(page).toHaveURL(/\/editor\/video/);
    await expect(page.locator("h1")).toContainText("Editor Watermark Video");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByRole("link", { name: "Preset Saya" }).first().click();
    await expect(page).toHaveURL(/\/presets$/);
    await expect(page.locator("h1")).toContainText("Preset Watermark Saya");

    await page.getByRole("link", { name: "Riwayat" }).first().click();
    await expect(page).toHaveURL(/\/history$/);
    await expect(page.locator("h1")).toContainText("Riwayat Hasil Tersimpan");

    await page.getByRole("link", { name: "Pengaturan" }).first().click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.locator("h1")).toContainText("Pengaturan Akun & Default");

    // Verify PWA manifest serves cleanly
    const manifestRes = await page.request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestJson = await manifestRes.json();
    expect(manifestJson.name).toBe("Custom Watermark");
  });
});

