import { expand } from "../../sim/survey";
import { Water } from "../../sim/water";
import { populate } from "../../sim/ecology";
import { Heightfield } from "../../sim/height";
import { decode } from "../../sim/height";
async function read(base: string, name: string) {
  const res = await fetch(base + name + ".bin?v=" + __WORLD__);
  if (!res.ok) throw Error("Survey missing: " + name);
  const stream = res.body!.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
// Cache the exact row deltas and seven derived maps, never a player save.
// A partial write or evicted entry falls back to the authoritative binaries.
async function savedGrid(base: string, enabled: boolean) {
  if (!enabled || !self.caches) return;
  try {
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
self.onmessage = ({ data }) =>
  void generate(data.base, data.enabled).catch((e) =>
    self.postMessage({ error: String(e) }),
  );
async function generate(base: string, enabled: boolean) {
  const start = performance.now();
  const extension = read(base, "reach");
  const rocks = read(base, "karst");
  const config = fetch(base + "manifest.json?v=" + __WORLD__).then((r) =>
    r.json(),
  );
  const extras = Promise.all([read(base, "channel"), read(base, "water")]);
  const store = await savedGrid(base, enabled);
  const { n, reach } = await config;
  const [rows, layers] = store?.cached ?? [];
  const hit =
    rows?.byteLength === 2 * n * n && layers?.byteLength === 7 * n * n;
  const [height, drainage] = hit
    ? [new Uint8Array(rows!), new Uint8Array()]
    : await Promise.all([read(base, "folds"), read(base, "drainage")]);
  const [channel, hydro] = await extras;
  self.postMessage(38);
  const unpack = performance.now();
  const masks = hit ? new Uint8Array(layers!) : expand(height, drainage, n);
  if (!hit && store) {
    for (const [i, bytes] of [height, masks].entries()) {
      void store.cache
        .put(store.paths[i], new Response(bytes.buffer as ArrayBuffer))
        .catch(() => {});
    }
  }
  const field = decode(height, masks, n);
  const h = new Heightfield(field.data, field.maps);
  h.cells = reach.cells;
  const outer = (h.outer = new Uint16Array((await extension).buffer));
  const water = new Water(
    JSON.parse(new TextDecoder().decode(channel)),
    (x, z) => h.at(x, z),
  );
  const grow = performance.now();
  const survey = {
    channel,
    hydro,
    ...field,
    ...populate(h, 7543, 620, water),
  };
  const end = performance.now();
  self.postMessage(49);
  const karst = await rocks;
  self.postMessage(
    {
      ...survey,
      outer,
      cells: reach.cells,
      karst,
      times: {
        hit,
        read: unpack - start,
        decode: grow - unpack,
        populate: end - grow,
      },
    },
    {
      transfer: [
        outer.buffer,
        karst.buffer,
        ...Object.values(survey).map((v) => v.buffer),
      ],
    },
  );
}
