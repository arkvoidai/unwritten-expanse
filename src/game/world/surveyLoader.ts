import { readGrove, storeGrove } from "./groveCache";
import { expand } from "../../sim/survey";
import { Water } from "../../sim/water";
import { populate, replay } from "../../sim/ecology";
import { Heightfield } from "../../sim/height";
import { decode } from "../../sim/height";
import { gunzipSync } from "fflate";
async function resource(url: string, binary: boolean) {
  for (let attempt = 0; ; attempt++) {
    const abort = new AbortController(),
      timeout = setTimeout(() => abort.abort(), attempt ? 30000 : 18000);
    try {
      const res = await fetch(url + (attempt ? "&refresh=1" : ""), {
        signal: abort.signal,
        cache: attempt ? "reload" : "default",
      });
      if (!res.ok) throw Error("World request " + res.status);
      if (!binary) return await res.json();
      if (typeof DecompressionStream === "undefined" || !res.body)
        return gunzipSync(new Uint8Array(await res.arrayBuffer()));
      const stream = res.body.pipeThrough(new DecompressionStream("gzip"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (error) {
      if (attempt) throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}
async function read(
  base: string,
  name: string,
): Promise<Uint8Array<ArrayBuffer>> {
  return resource(base + name + ".bin?v=" + __WORLD__, true);
}
// Cache the exact row deltas and seven derived maps, never a player save.
// A partial write or evicted entry falls back to the authoritative binaries.
async function savedGrid(base: string, enabled: boolean) {
  if (!enabled) return;
  try {
    if (!self.caches) return;
    const key = "reach-grid-" + __WORLD__;
    const cache = await caches.open(key);
    const paths = [base + "rows", base + "layers"];
    const cached = await Promise.all(
      paths.map(async (path) => (await cache.match(path))?.arrayBuffer()),
    );
    return { cache, paths, cached };
  } catch {
    return;
  }
}
export async function generate(
  base: string,
  enabled: boolean,
  progress: (n: number) => void,
  pending?: Promise<void>[],
) {
  const start = performance.now();
  // Start all independent requests together. A slow storage backend must
  // not gate a healthy network.
  const cached = Promise.race([
    savedGrid(base, enabled),
    new Promise<undefined>((r) => setTimeout(() => r(undefined), 350)),
  ]);
  const source = cached.then(async (store) => {
    const [rows, layers] = store?.cached ?? [];
    const hit = rows?.byteLength === 8388608 && layers?.byteLength === 29360128;
    if (hit)
      return {
        store,
        hit,
        height: new Uint8Array(rows!),
        layers,
        drainage: new Uint8Array(),
      };
    const [height, drainage] = await Promise.all([
      read(base, "folds"),
      read(base, "drainage"),
    ]);
    return { store, hit, height, drainage, layers };
  });
  // Decode as soon as both relief files arrive, overlapping rock transfer.
  const terrain = source.then((data) => {
    const start = performance.now();
    const masks = data.hit
      ? new Uint8Array(data.layers!)
      : expand(data.height, data.drainage, 2048);
    const field = decode(data.height, masks, 2048);
    return { ...data, field, masks, decodeMs: performance.now() - start };
  });
  const recipe = read(base, "grove").catch(() => undefined);
  let received = 0;
  function track<T>(part: Promise<T>) {
    return part.then((value) => {
      progress(12 + 4 * ++received);
      return value;
    });
  }
  const [
    { n, reach },
    extension,
    karst,
    channel,
    hydro,
    { store, hit, height, field, masks, decodeMs },
    decisions,
  ] = await Promise.all([
    track(resource(base + "manifest.json?v=" + __WORLD__, false)),
    track(read(base, "reach")),
    track(read(base, "karst")),
    track(read(base, "channel")),
    track(read(base, "water")),
    track(terrain),
    recipe,
  ]);
  if (n !== 2048 || !reach?.cells?.length) throw Error("Incompatible survey");
  progress(38);
  const unpack = performance.now();

  if (!hit && store) {
    for (const [i, bytes] of [height, masks].entries()) {
      void store.cache
        .put(store.paths[i], new Response(bytes.buffer as ArrayBuffer))
        .catch(() => {});
    }
  }
  const groveKey = base + "grove";
  const saved =
    hit && store && pending
      ? Promise.race([
          readGrove(store.cache, groveKey),
          new Promise<undefined>((resolve) =>
            setTimeout(() => resolve(undefined), 350),
          ),
        ])
      : undefined;

  const h = new Heightfield(field.data, field.maps);
  h.cells = reach.cells;
  const outer = (h.outer = new Uint16Array(extension.buffer));
  const water = new Water(
    JSON.parse(new TextDecoder().decode(channel)),
    (x, z) => h.at(x, z),
  );
  const grow = performance.now();
  const cachedGrove = await saved;
  const baked = !cachedGrove && decisions ? replay(h, decisions) : undefined;
  const grove = cachedGrove ?? baked ?? populate(h, 7543, 620, water);
  if (!cachedGrove && store && pending)
    pending.push(storeGrove(store.cache, groveKey, grove));
  const survey = {
    channel,
    hydro,
    ...field,
    ...grove,
  };
  const end = performance.now();
  progress(49);
  return {
    ...survey,
    outer,
    cells: reach.cells,
    karst,
    times: {
      hit,
      groveHit: !!cachedGrove,
      baked: !!baked,
      read: unpack - start - decodeMs,
      decode: decodeMs,
      populate: end - grow,
    },
  };
}
