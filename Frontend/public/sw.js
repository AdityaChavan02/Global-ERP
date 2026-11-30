/* Service worker: makes the site installable and keeps the app files quick. It never stores anything from /api or /storage
   (salary, identity and attendance data are never kept on the phone by this worker). */
const CACHE = "clusterhr-static-v2";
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
      // A file removed by a newer version is answered with the start page: never keep that in place of the file.
      if (res.ok && !(res.headers.get("content-type") || "").includes("text/html")) c.put(req, res.clone());
      return res;
    }));
  }
  // Pages and everything else go to the network, so a new version is picked up at once.
});

// A push carries no content. Read the newest notification from our own server under the person's sign-in; if they are
// signed out, say only that something is waiting.
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let title = "ClusterHR";
    let body = "You have a new notification. Open the app to read it.";
    try {
      const res = await fetch("/api/notifications?unreadOnly=true&limit=50", { credentials: "include", cache: "no-store" });
      if (res.ok) {
        const rows = (await res.json()).data || [];
        const newest = rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
        if (newest) { title = newest.title; body = newest.body; }
      }
    } catch (err) { /* keep the plain message */ }
    await self.registration.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "clusterhr" , renotify: true });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (open) { await open.focus(); return open.navigate("/inbox"); }
    return self.clients.openWindow("/inbox");
  })());
});
