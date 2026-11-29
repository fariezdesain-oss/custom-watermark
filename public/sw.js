/* Custom Watermark Service Worker — Cache-First for /vendor/ffmpeg & static, Network-Only for API/Auth/Signed URLs */

const STATIC_CACHE = "cw-static-v1";
const FFMPEG_CACHE = "cw-ffmpeg-v1";
const PAGES_CACHE = "cw-pages-v1";
const ALL_CACHES = new Set([STATIC_CACHE, FFMPEG_CACHE, PAGES_CACHE]);

const PRECACHE_ASSETS = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon.svg",
];

function hasSignedQueryParams(url) {
  return (
    url.searchParams.has("X-Amz-Signature") ||
    url.searchParams.has("X-Amz-Algorithm") ||
    url.searchParams.has("token") ||
    url.searchParams.has("sig")
  );
}

function isNetworkOnlyRequest(request, url) {
  if (request.method !== "GET") return true;
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith("/api/")) return true;
  if (url.pathname.startsWith("/auth/")) return true;
  if (hasSignedQueryParams(url)) return true;
  return false;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("cw-") && !ALL_CACHES.has(k))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(PAGES_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Strict Network-Only: /api/*, /auth/*, Supabase, R2/B2, and any signed URLs
  if (isNetworkOnlyRequest(request, url)) {
    return;
  }

  if (url.pathname.startsWith("/vendor/ffmpeg/")) {
    event.respondWith(cacheFirst(request, FFMPEG_CACHE));
    return;
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
  }
});

