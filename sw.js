// Offline support: app shell + CDN libraries. The voice model itself is cached by the library in the browser Cache API.
const APP = "vo-app-v1", LIB = "vo-lib-v1";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith("vo-") && k !== APP && k !== LIB) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);

  if (u.origin === location.origin) {
    // network first (so updates arrive), fall back to cache when offline
    e.respondWith(
      fetch(req).then((r) => {
        if (r.ok) { const cp = r.clone(); caches.open(APP).then((c) => c.put(req, cp)); }
        return r;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")))
    );
  } else if (u.hostname === "cdn.jsdelivr.net") {
    // cache first for pinned libraries + wasm runtime
    e.respondWith(caches.open(LIB).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    }));
  }
});
