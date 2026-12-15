const CACHE = "humanizzer-v1.2.4";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/apple-touch-icon.png",
  "./assets/favicon-32.png",
  "./engine/unicode-cleaner.js",
  "./engine/ai-signs.js",
  "./engine/file-parser.js",
  "./engine/typewriter.js",
  "./engine/humanizer.js",
  "./engine/readability.js",
  "./engine/human-likeness.js",
  "./engine/diff.js",
  "./engine/audit.js",
  "./engine/docx-writer.js"
];

// Install: pre-cache all assets, then activate immediately.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

// Activate: delete ALL old caches so stale v1.1.0 files are purged.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch: network-first strategy so users always get the latest version.
// Falls back to cache only when offline. This fixes the "no changes" bug
// where the old cache-first SW served stale v1.1.0 files forever.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || new Response("Offline", { status: 503 })))
  );
});
