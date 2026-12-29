// Offline support for IB Accounting Trainer.
// App files: network first (so updates arrive), cached copy when offline.
// Fonts: cached after first load.
const VERSION = "ibacct-v11";
const APP = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];
self.addEventListener("install", e => {
  // "reload" skips the browser's HTTP cache, so a new version never stores an old page.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP.map(u => new Request(u, {cache: "reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("ibacct-") && k !== VERSION && k !== "ibacct-fonts").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
function timeout(ms){ return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)); }
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open("ibacct-fonts").then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Only this app's own files: leave other apps in sub-folders (like /valuation/) alone.
  const base = new URL("./", self.location).pathname;
  if (!url.pathname.startsWith(base) || url.pathname.slice(base.length).includes("/")) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      // "no-cache" asks GitHub whether the file changed instead of reusing a copy for 10 minutes.
      const res = await Promise.race([fetch(req.url, {cache: "no-cache", credentials: "same-origin"}), timeout(4000)]);
      if (res && res.ok) cache.put(req.mode === "navigate" ? "./index.html" : req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req.mode === "navigate" ? "./index.html" : req, {ignoreSearch: true})) ||
             (await cache.match("./index.html")) || Response.error();
    }
  })());
});
