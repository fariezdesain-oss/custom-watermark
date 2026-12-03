import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { config as proxyConfig, proxy } from "@/proxy";
import {
  buildEditorPathWithQuery,
  isProtectedPath,
  sanitizeNextPath,
} from "@/server/auth/route-guard";

const PROTECTED_PATHS = [
  "/editor",
  "/editor/video",
  "/presets",
  "/history",
  "/settings",
];

describe("Route protection proxy without Guest Mode (T-005)", () => {
  it("matches all required protected workspace routes", () => {
    for (const path of PROTECTED_PATHS) {
      expect(isProtectedPath(path)).toBe(true);
    }
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/register")).toBe(false);
    expect(proxyConfig.matcher).toEqual([
      "/editor",
      "/editor/:path*",
      "/presets",
      "/presets/:path*",
      "/history",
      "/history/:path*",
      "/settings",
      "/settings/:path*",
    ]);
  });

  it("redirects unauthenticated visitors on all protected routes to /login?next=...", () => {
    for (const path of PROTECTED_PATHS) {
      const req = new NextRequest(`http://localhost:3000${path}`);
      const res = proxy(req);
      expect(res.status).toBe(307);
      const location = res.headers.get("location");
      expect(location).toBe(
        `http://localhost:3000/login?next=${encodeURIComponent(path)}`,
      );
    }
  });

  it("blocks and strips ?guest=1 bypass attempts on protected routes", () => {
    const req = new NextRequest("http://localhost:3000/editor?guest=1&mode=tiling");
    const res = proxy(req);
    expect(res.status).toBe(307);
    const location = res.headers.get("location");
    expect(location).toBe(
      `http://localhost:3000/login?next=${encodeURIComponent("/editor?mode=tiling")}`,
    );
    expect(sanitizeNextPath("//evil.example/steal")).toBe("/editor");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/editor");
    expect(sanitizeNextPath("/%5cevil.com")).toBe("/editor");
    expect(sanitizeNextPath("/editor?guest=1")).toBe("/editor");
    expect(sanitizeNextPath("/editor?guest=1&mode=tiling")).toBe(
      "/editor?mode=tiling",
    );
  });

  it("allows authenticated users with Better Auth session cookie to proceed", () => {
    for (const path of PROTECTED_PATHS) {
      const req = new NextRequest(`http://localhost:3000${path}`, {
        headers: {
          cookie: "better-auth.session_token=valid.token.signature",
        },
      });
      const res = proxy(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
      expect(res.headers.get("x-middleware-next")).toBe("1");
    }
  });

  it("rebuilds editor path preserving preset and config query parameters", () => {
    expect(buildEditorPathWithQuery("/editor", {})).toBe("/editor");
    expect(
      buildEditorPathWithQuery("/editor", {
        preset: "wm-123",
        config: '{"opacity":70}',
      }),
    ).toBe("/editor?preset=wm-123&config=%7B%22opacity%22%3A70%7D");
    expect(
      buildEditorPathWithQuery("/editor/video", {
        preset: "wm-9",
      }),
    ).toBe("/editor/video?preset=wm-9");
  });
});
