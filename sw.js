// Release packaging supplies a version and the exact local shell URLs.
const release = self.KESHBEKER_RELEASE;
const prefix = "keshbeker-shell-";
const cacheName = release && prefix + release.commit;
const scope = self.registration.scope;
const shell = new Set((release?.assets ?? []).map(file => new URL(file, scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    if (release) {
      const cache = await caches.open(cacheName);
      await cache.addAll([...shell].map(url => new Request(url, { cache: "reload" })));
    }
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    if (release) {
      await Promise.all((await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName)
        .map(key => caches.delete(key)));
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.mode === "navigate" && request.url.startsWith(scope)) {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(async error => {
      if (!release) return fetch(request);
      const cached = await caches.match(new URL("index.html", scope), { cacheName });
      if (!cached) throw error;
      return cached;
    }));
  } else if (shell.has(request.url)) {
    event.respondWith(caches.match(request, { cacheName }).then(cached => cached ?? fetch(request)));
  }
});
