const CACHE = "quotation-maker-v6";
const SHELL = [
  "/",
  "/QuotationManagementSystem",
  "/manifest.webmanifest",
  "/icon.svg",
  "/letterhead-template.pdf",
  "/signature.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.allSettled(SHELL.map((url) => cache.add(url))),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
      self.clients.claim(),
    ]),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "WARM_CACHE") {
    const urls = Array.isArray(event.data.urls) ? event.data.urls : [];
    const targets = [...new Set([...SHELL, ...urls])].filter((url) => typeof url === "string");
    event.waitUntil(
      caches.open(CACHE).then((cache) =>
        Promise.allSettled(
          targets.map((url) =>
            cache.match(url).then((existing) => (existing ? existing : cache.add(url))),
          ),
        ),
      ),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match("/QuotationManagementSystem") || caches.match("/"))),
    );
    return;
  }

  if (
    request.url.includes("/_next/static/") ||
    request.url.endsWith("/letterhead-template.pdf") ||
    request.url.endsWith("/signature.png") ||
    request.url.endsWith("/manifest.webmanifest") ||
    request.url.endsWith("/icon.svg") ||
    request.url.includes("/icons/")
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
