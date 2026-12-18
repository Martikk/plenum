/* Drevark service worker: lets the app open and run without a connection.
 * - Pages and the app's JS/CSS are cached at install from /precache.json (written at build time).
 * - Pages: network first, cached copy when offline (query strings ignored, e.g. /work-orders/view?id=…).
 * - Hashed build assets: cache first.
 * - API calls are never cached here; offline data lives in the app's own storage and outbox. */
const VERSION = "plenum-sw-3";
const CACHE = VERSION;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const res = await fetch("/precache.json", { cache: "no-store" });
    const { files } = await res.json();
    const cache = await caches.open(CACHE);
    // Add in small batches so one missing file doesn't fail the whole install.
    for (let i = 0; i < files.length; i += 20) await Promise.all(files.slice(i, i + 20).map((f) => cache.add(f).catch(() => {})));
    const critical=files.filter(p=>p==="/my"||p==="/my.txt"||p.startsWith("/_next/static/chunks/")||p.endsWith(".css"));
    const missing=await Promise.all(critical.map(async p=>(await cache.match(p))?null:p));
    if(missing.some(Boolean))throw Error("Incomplete offline build");
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const current = CACHE;
    if (current) await Promise.all(keys.filter((k) => k.startsWith("plenum-sw") && k !== current).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const pageKey = (url) => { const p = url.pathname.replace(/\/$/, "") || "/"; return p.endsWith(".html") ? p.slice(0, -5) || "/" : p; };

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // API and fonts: not ours
  if (url.pathname === "/precache.json" || url.pathname === "/sw.js") return;

  if (url.pathname === "/drevark-building.webp" || url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((cache) => cache.put(req, c)); return r; })));
    return;
  }
  if (req.mode === "navigate" || url.pathname.endsWith(".txt")) {
    const key = url.pathname.endsWith(".txt") ? url.pathname : pageKey(url);
    event.respondWith(fetch(req).then((r) => {
      if (r.ok) { const c = r.clone(); caches.open(CACHE).then((cache) => cache.put(key, c)); }
      return r;
    }).catch(async () => (await caches.match(key, { ignoreSearch: true })) || (await caches.match(key + ".html", { ignoreSearch: true })) || (await caches.match("/", { ignoreSearch: true })) || Response.error()));
  }
});

// ---- Push notifications (sent encrypted by the Plenum API; see /api/me/push)
self.addEventListener("push", (event) => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch { m = { title: "Drevark", body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(m.title || "Drevark", {
    body: m.body || "", tag: m.tag, renotify: !!m.tag, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png",
    data: { url: m.url || "/" },
  }));
});

// Tap → focus an open Plenum window and go to the record, or open a new one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const w = wins.find((c) => new URL(c.url).origin === self.location.origin);
    if (w) { await w.focus(); return w.navigate(url).catch(() => self.clients.openWindow(url)); }
    return self.clients.openWindow(url);
  })());
});

// The browser rotated the subscription: re-register it with the server using the saved token.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(self.clients.matchAll({ type: "window" }).then((wins) => wins.forEach((w) => w.postMessage({ type: "push-resubscribe" }))));
});
