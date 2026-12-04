import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("PWA Manifest, Maskable Icons & Service Worker (T-021)", () => {
  it("menghasilkan manifest standalone dengan ikon 192x192 dan 512x512 maskable", () => {
    const data = manifest();
    expect(data.display).toBe("standalone");
    expect(data.start_url).toBe("/");

    const icons = data.icons ?? [];
    expect(
      icons.some(
        (icon) => icon.sizes === "192x192" && icon.type === "image/png",
      ),
    ).toBe(true);
    expect(
      icons.some(
        (icon) =>
          icon.sizes === "512x512" &&
          icon.type === "image/png" &&
          icon.purpose === "maskable",
      ),
    ).toBe(true);

    for (const icon of icons) {
      if (!icon.src) continue;
      const diskPath = path.join(process.cwd(), "public", icon.src.replace(/^\//, ""));
      expect(existsSync(diskPath)).toBe(true);
    }
  });

  it("public/sw.js meng-cache app shell dan /vendor/ffmpeg/* serta mengecualikan /api/* dan signed URL", () => {
    const swPath = path.join(process.cwd(), "public", "sw.js");
    expect(existsSync(swPath)).toBe(true);
    const source = readFileSync(swPath, "utf8");

    expect(source).toContain("/vendor/ffmpeg/");
    expect(source).toContain("FFMPEG_VENDOR_CACHE");
    expect(source).toContain('url.pathname.startsWith("/api/")');
    expect(source).toContain("url.origin !== self.location.origin");
    expect(source).toContain("X-Amz-Signature");
    expect(source).toContain("handleCacheFirst");
    expect(source).toContain("handleNetworkFirst");
    expect(source).toContain('"/editor"');
    expect(source).toContain('"/presets"');
    expect(source).not.toContain('"/history"');
    expect(source).toContain('"/settings"');
    expect(source).toContain("ignoreSearch");
  });
});
