const CACHE_NAME = "farhangnama-public-shell-v1";
const SHELL_URLS = ["/", "/offline", "/manifest.webmanifest", "/brandmark.jpg", "/icon-192.png", "/icon-512.png"];
const PRIVATE_PATH = /^\/(?:admin|profile|chat|support|login)(?:\/|$)/;
const STORY_PATH = /^\/story\/[0-9a-f-]{36}$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("farhangnama-") && key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === "basic") event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone())));
      return response;
    })());
    return;
  }
  if (request.mode !== "navigate" || PRIVATE_PATH.test(url.pathname) || url.search) return;
  const cacheable = url.pathname === "/" || STORY_PATH.test(url.pathname);
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (cacheable && response.ok && response.type === "basic" && !response.redirected) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
        event.waitUntil(response.clone().text().then((html) => {
          const assets = [...html.matchAll(/(?:src|href)=["']([^"']*\/_next\/static\/[^"']+)["']/g)].map((match) => new URL(match[1], self.location.origin));
          return Promise.allSettled([...new Map(assets.filter((asset) => asset.origin === self.location.origin).map((asset) => [asset.href, asset])).values()].map((asset) => fetch(asset.href).then((file) => file.ok && file.type === "basic" ? cache.put(asset.href, file) : undefined)));
        }).catch(() => undefined));
      }
      return response;
    } catch {
      const cached = cacheable ? await caches.match(request) : null;
      if (cached) return cached;
      return (await caches.match("/offline")) || Response.error();
    }
  })());
});
