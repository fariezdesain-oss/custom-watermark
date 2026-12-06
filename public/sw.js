const APP_SHELL_CACHE = "wm-studio-shell-v6";
const FFMPEG_VENDOR_CACHE = "wm-studio-ffmpeg-vendor-v1";
const VALID_CACHES = new Set([APP_SHELL_CACHE, FFMPEG_VENDOR_CACHE]);

const PRECACHE_URLS = [
  "/button.js",
  "/slider.js",
  "/toggle.js",
  "/progress.js",
  "/toast.js",
  "/favicon.ico",
  "/images/kumo-papercut-light.jpg",
  "/images/kumo-papercut-dark.jpg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
];

const PROTECTED_ROUTE_PREFIXES = [
  "/editor",
  "/presets",
  "/settings",
];

function isProtectedRoute(pathname) {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/"),
  );
}

function isLocalhost(url) {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

function isCacheFirstStaticPath(pathname, url) {
  if (pathname.startsWith("/_next/static/") && isLocalhost(url)) {
    return false;
  }
  return (
    pathname.startsWith("/vendor/ffmpeg/") ||
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/images/") ||
    pathname === "/button.js" ||
    pathname === "/slider.js" ||
    pathname === "/toggle.js" ||
    pathname === "/progress.js"
  );
}

function isSignedOrApiUrl(url) {
  if (url.origin !== self.location.origin) {
    return true;
  }
  if (url.pathname.startsWith("/api/")) {
    return true;
  }
  if (
    url.searchParams.has("X-Amz-Signature") ||
    url.searchParams.has("Signature") ||
    url.searchParams.has("ttl")
  ) {
    return true;
  }
  return false;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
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
            .filter((key) => !VALID_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function handleCacheFirst(request, cacheName, ignoreSearch = false) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, ignoreSearch ? { ignoreSearch: true } : undefined);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok && !response.redirected) {
    await cache.put(request, response.clone());
  }
  return response;
}

async function handleNetworkFirst(request) {
  const cache = await caches.open(APP_SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && !response.redirected) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (isSignedOrApiUrl(url) || isProtectedRoute(url.pathname)) {
    return;
  }

  if (url.pathname.startsWith("/vendor/ffmpeg/")) {
    event.respondWith(handleCacheFirst(request, FFMPEG_VENDOR_CACHE, true));
    return;
  }

  if (isCacheFirstStaticPath(url.pathname, url)) {
    event.respondWith(handleCacheFirst(request, APP_SHELL_CACHE));
    return;
  }

  if (isLocalhost(url) && url.pathname.startsWith("/_next/")) {
    return;
  }

  const acceptHeader = request.headers.get("accept") || "";
  if (request.mode === "navigate" || acceptHeader.includes("text/html")) {
    event.respondWith(handleNetworkFirst(request));
  }
});
