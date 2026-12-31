// The browser activates a replacement after existing game tabs close.
// HTML always comes from the network. Keep mutable URLs out of the cache.
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (
          key.startsWith("reach-") &&
          key !== gridCache &&
          key !== nameOfCache
        )
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
async function cached(request) {
  const cache = await caches.open(nameOfCache).catch(() => null);
  const hit = await cache?.match(request).catch(() => null);
  if (hit) return hit;
  const response = await fetch(request);
  if (
    response.ok &&
    !response.redirected &&
    response.status === 200 &&
    !response.headers.get("content-type")?.includes("text/html")
  ) {
    await cache?.put(request, response.clone()).catch(() => {});
  }
  return response;
}
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method === "GET" &&
    url.origin === self.location.origin &&
    urls.includes(url.pathname + url.search)
  )
    event.respondWith(cached(event.request));
});
self.addEventListener("message", (event) => {
  if (event.data === "warm")
    event.waitUntil(
      (async () => {
        for (const path of urls)
          await cached(new Request(path, { cache: "force-cache" })).catch(
            () => {},
          );
      })(),
    );
});
