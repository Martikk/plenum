/* Plenum service worker: lets the app open and run without a connection.
 * - Pages and the app's JS/CSS are cached at install from /precache.json (written at build time).
 * - Pages: network first, cached copy when offline (query strings ignored, e.g. /work-orders/view?id=…).
 * - Hashed build assets: cache first.
 * - API calls are never cached here; offline data lives in the app's own storage and outbox. */
const VERSION = "plenum-sw-1";
let CACHE = VERSION;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const res = await fetch("/precache.json", { cache: "no-store" });
    const { version, files } = await res.json();
    CACHE = `${VERSION}-${version}`;
    const cache = await caches.open(CACHE);
    // Add in small batches so one missing file doesn't fail the whole install.
    for (let i = 0; i < files.length; i += 20) await Promise.all(files.slice(i, i + 20).map((f) => cache.add(f).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const res = await fetch("/precache.json", { cache: "no-store" }).catch(() => null);
    const current = res ? `${VERSION}-${(await res.json()).version}` : null;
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

  if (url.pathname.startsWith("/_next/static/")) {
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
