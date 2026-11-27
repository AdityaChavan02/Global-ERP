/* Service worker: makes the site installable and keeps the app files quick. It never stores anything from /api or /storage
   (salary, identity and attendance data are never kept on the phone by this worker). */
const CACHE = "clusterhr-static-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api") || url.pathname.startsWith("/storage") || url.pathname.startsWith("/iclock")) return; // never cached
  // Built files have fingerprinted names and face models never change: serve from the cache, fill it on first use.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/models/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
  }
  // Pages and everything else go to the network, so a new version is picked up at once.
});
