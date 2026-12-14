// Offline support, notifications, and optional Turbo mode (cross-origin isolation for multi-core WASM).
const APP = "vo-app-v8", LIB = "vo-lib-v1", CFG = "vo-cfg";
const SHELL = ["./", "./index.html", "./worker.js?v=8", "./vault.js?v=8", "./hindi.js?v=8", "./reel.html", "./reel.js?v=8", "./llm.js?v=8", "./cloud.js?v=8", "./manifest.webmanifest", "./icon.svg"];
let turbo = null;
const isTurbo = async () => { if (turbo === null) turbo = !!(await (await caches.open(CFG)).match("turbo")); return turbo; };
const iso = (r) => {
  if (!r || r.type === "opaque" || r.status === 0) return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin"); h.set("Cross-Origin-Embedder-Policy", "require-corp"); h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
const out = async (r) => (await isTurbo()) ? iso(r) : r;

self.addEventListener("install", (e) => { e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("vo-") && ![APP, LIB, CFG].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("message", (e) => {
  if (e.data?.turbo === undefined) return;
  turbo = !!e.data.turbo;
  e.waitUntil(caches.open(CFG).then((c) => turbo ? c.put("turbo", new Response("1")) : c.delete("turbo")));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => l[0] ? l[0].focus() : self.clients.openWindow("./")));
});
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    e.respondWith(fetch(req, { cache: "no-cache" }).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(APP).then((c) => c.put(req, cp)); } return out(r); })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")).then(out)));
  } else if (u.hostname === "cdn.jsdelivr.net") {
    e.respondWith(caches.open(LIB).then(async (c) => { const hit = await c.match(req); if (hit) return hit; const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }));
  }
});
