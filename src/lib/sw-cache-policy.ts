export type CacheStrategy = "network-only" | "cache-first-ffmpeg" | "cache-first-static" | "network-first-page";

export const FFMPEG_CACHE_NAME = "cw-ffmpeg-v1";

export const FFMPEG_VENDOR_ASSETS = [
  "/vendor/ffmpeg/ffmpeg.js",
  "/vendor/ffmpeg/814.ffmpeg.js",
  "/vendor/ffmpeg/ffmpeg-core.js",
  "/vendor/ffmpeg/ffmpeg-core.wasm",
] as const;

/**
 * Classifies an HTTP request using the exact routing rules enforced by `public/sw.js`.
 */
export function classifyRequestStrategy(
  requestUrl: string,
  appOrigin: string,
  method = "GET",
  mode: RequestMode = "cors",
): CacheStrategy {
  if (method.toUpperCase() !== "GET") {
    return "network-only";
  }

  const url = new URL(requestUrl, appOrigin);
  if (url.origin !== appOrigin) {
    return "network-only";
  }

  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.searchParams.has("X-Amz-Signature") ||
    url.searchParams.has("X-Amz-Algorithm") ||
    url.searchParams.has("token") ||
    url.searchParams.has("sig")
  ) {
    return "network-only";
  }

  if (url.pathname.startsWith("/vendor/ffmpeg/")) {
    return "cache-first-ffmpeg";
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    return "cache-first-static";
  }

  if (mode === "navigate") {
    return "network-first-page";
  }

  return "network-only";
}

export async function inspectFfmpegCacheStatus(): Promise<{
  supported: boolean;
  cachedCount: number;
  totalCount: number;
}> {
  if (typeof window === "undefined" || !("caches" in window)) {
    return {
      supported: false,
      cachedCount: 0,
      totalCount: FFMPEG_VENDOR_ASSETS.length,
    };
  }
  const cache = await window.caches.open(FFMPEG_CACHE_NAME);
  const matches = await Promise.all(
    FFMPEG_VENDOR_ASSETS.map((url) => cache.match(url)),
  );
  return {
    supported: true,
    cachedCount: matches.filter(Boolean).length,
    totalCount: FFMPEG_VENDOR_ASSETS.length,
  };
}

export async function warmFfmpegCache(): Promise<number> {
  if (typeof window === "undefined" || !("caches" in window)) {
    throw new Error("Cache API tidak tersedia pada browser ini.");
  }
  const cache = await window.caches.open(FFMPEG_CACHE_NAME);
  let stored = 0;
  await Promise.all(
    FFMPEG_VENDOR_ASSETS.map(async (url) => {
      const res = await fetch(url);
      if (res.ok) {
        await cache.put(url, res.clone());
        stored += 1;
      }
    }),
  );
  return stored;
}

export async function clearFfmpegCache(): Promise<boolean> {
  if (typeof window === "undefined" || !("caches" in window)) {
    return false;
  }
  return window.caches.delete(FFMPEG_CACHE_NAME);
}

