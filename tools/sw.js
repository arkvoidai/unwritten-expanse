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
async function lookup(request) {
  const cache = await caches.open(nameOfCache);
  return { cache, hit: await cache.match(request) };
}
async function cached(request, event) {
  // A busy Android storage backend must not keep a healthy network idle.
  const { cache, hit } = await Promise.race([
    lookup(request).catch(() => ({})),
    new Promise((resolve) => setTimeout(() => resolve({}), 500)),
  ]);
  if (hit) return hit;
  const response = await fetch(request);
  if (
    response.ok &&
    !response.redirected &&
    response.status === 200 &&
    !response.headers.get("content-type")?.includes("text/html")
  ) {
    const write = cache?.put(request, response.clone()).catch(() => {});
    // Serve the original stream immediately. Background warming stays serial.
    if (event && write) event.waitUntil(write);
    else await write;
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
    event.respondWith(cached(event.request, event));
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
