import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classifyRequestStrategy } from "./sw-cache-policy";

const ORIGIN = "https://watermark.example.com";

describe("T-028: Service Worker & Cache Policy", () => {
  it("routes /vendor/ffmpeg/* and static assets to Cache-First while keeping /api/*, /auth/*, cross-origin, and signed URLs strictly Network-Only", () => {
    expect(
      classifyRequestStrategy(`${ORIGIN}/vendor/ffmpeg/ffmpeg-core.wasm`, ORIGIN),
    ).toBe("cache-first-ffmpeg");
    expect(
      classifyRequestStrategy(`${ORIGIN}/_next/static/chunks/main.js`, ORIGIN),
    ).toBe("cache-first-static");
    expect(
      classifyRequestStrategy(`${ORIGIN}/icons/icon-192.png`, ORIGIN),
    ).toBe("cache-first-static");
    expect(
      classifyRequestStrategy(`${ORIGIN}/editor`, ORIGIN, "GET", "navigate"),
    ).toBe("network-first-page");

    expect(
      classifyRequestStrategy(`${ORIGIN}/api/results`, ORIGIN),
    ).toBe("network-only");
    expect(
      classifyRequestStrategy(`${ORIGIN}/api/settings`, ORIGIN, "PATCH"),
    ).toBe("network-only");
    expect(
      classifyRequestStrategy(`${ORIGIN}/auth/callback?code=123`, ORIGIN),
    ).toBe("network-only");
    expect(
      classifyRequestStrategy(
        "https://bucket.r2.cloudflarestorage.com/results/u/a.png?X-Amz-Signature=xyz",
        ORIGIN,
      ),
    ).toBe("network-only");
    expect(
      classifyRequestStrategy(
        `${ORIGIN}/download?token=secret-jwt`,
        ORIGIN,
      ),
    ).toBe("network-only");
  });

  it("exists at public/sw.js with matching Network-Only exclusions and FFmpeg cache", () => {
    const swPath = path.resolve(process.cwd(), "public/sw.js");
    const content = fs.readFileSync(swPath, "utf8");
    expect(content).toContain("cw-ffmpeg-v1");
    expect(content).toContain("/vendor/ffmpeg/");
    expect(content).toContain("/api/");
    expect(content).toContain("/auth/");
    expect(content).toContain("X-Amz-Signature");
  });
});

