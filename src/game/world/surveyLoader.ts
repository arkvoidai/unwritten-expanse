import { readGrove, storeGrove } from "./groveCache";
import { expand } from "../../sim/survey";
import { Water } from "../../sim/water";
import { populate, replay } from "../../sim/ecology";
import { Heightfield } from "../../sim/height";
import { decode } from "../../sim/height";
import { gunzipSync } from "fflate";
// Retry a stalled transfer, not a slow but advancing connection. A worker can
// be killed between headers and the last chunk, so signal bytes as well.
async function resource(
  url: string,
  binary: boolean,
  tick: (fraction: number) => void,
) {
  for (let attempt = 0; ; attempt++) {
    const abort = new AbortController();
    let timeout: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => abort.abort(), attempt ? 16000 : 6500);
    };
    reset();
    try {
      const res = await fetch(url + (attempt ? "&refresh=1" : ""), {
        signal: abort.signal,
        cache: attempt ? "reload" : "default",
      });
      if (!res.ok || res.headers.get("content-type")?.includes("text/html"))
        throw Error("World request " + res.status);
      if (!binary) return await res.json();
      const total = Number(res.headers.get("content-length"));
      let bytes = 0;
      const body =
        res.body && typeof TransformStream !== "undefined"
          ? res.body.pipeThrough(
              new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
                transform(chunk, controller) {
                  bytes += chunk.byteLength;
                  reset();
                  tick(total > 0 ? Math.min(1, bytes / total) : 0);
                  controller.enqueue(chunk);
                },
              }),
            )
          : res.body;
      if (!body || typeof DecompressionStream === "undefined" || attempt)
        return gunzipSync(
          new Uint8Array(await (body ? new Response(body) : res).arrayBuffer()),
        );
      return new Uint8Array(
        await new Response(
          body.pipeThrough(new DecompressionStream("gzip")),
        ).arrayBuffer(),
      );
    } catch (error) {
      if (attempt) throw error;
    } finally {
      clearTimeout(timeout!);
    }
  }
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
  const fractions = new Map<string, number>();
  let lastSignal = 0;
  function track(name: string, fraction: number, done = false) {
    fractions.set(name, Math.max(fractions.get(name) ?? 0, fraction));
    const now = performance.now();
    if (!done && now - lastSignal < 180) return;
    lastSignal = now;
    let sum = 0;
    for (const f of fractions.values()) sum += f;
    progress(12 + 3 * sum);
  }
  function read(
    name: "manifest",
  ): Promise<{ n: number; reach: { cells: import("../../sim/reach").Cell[] } }>;
  function read(name: string): Promise<Uint8Array<ArrayBuffer>>;
  async function read(name: string) {
    const bin = name !== "manifest";
    const data = await resource(
      base +
        name +
        (bin ? ".bin" : ".json") +
        "?v=" +
        __WORLD__ +
        (enabled ? "" : "&fresh=1"),
      bin,
      (f) => track(name, f),
    );
    track(name, 1, true);
    return data;
  }
  // Start all independent requests together. A slow storage backend must
  // not gate a healthy network.
  const cached = Promise.race([
    savedGrid(base, enabled),
    new Promise<undefined>((r) => setTimeout(() => r(undefined), 350)),
  ]);
  const source = cached.then(async (store) => {
    const [rows, layers] = store?.cached ?? [];
    const hit = rows?.byteLength === 8388608 && layers?.byteLength === 29360128;
    if (hit) {
      track("folds", 1, true);
      track("drainage", 1, true);
      return {
        store,
        hit,
        height: new Uint8Array(rows!),
        layers,
        drainage: new Uint8Array(),
      };
    }
    const [height, drainage] = await Promise.all([
      read("folds"),
      read("drainage"),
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
  const recipe = read("grove").catch(() => undefined);
  const [
    { n, reach },
    extension,
    karst,
    channel,
    hydro,
    { store, hit, height, field, masks, decodeMs },
    decisions,
  ] = await Promise.all([
    read("manifest"),
    read("reach"),
    read("karst"),
    read("channel"),
    read("water"),
    terrain,
    recipe,
  ]);
  if (n !== 2048 || !reach?.cells?.length) throw Error("Incompatible survey");
  progress(38);
  const unpack = performance.now();

  if (!hit && store) {
    for (const [i, bytes] of [height, masks].entries()) {
      const writing = store.cache
        .put(store.paths[i], new Response(bytes.buffer as ArrayBuffer))
        .catch(() => {});
      pending?.push(writing);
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
