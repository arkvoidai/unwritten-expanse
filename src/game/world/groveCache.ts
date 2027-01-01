import { type Grove, stride, side } from "../../sim/ecology";
const count = side * side + 1;
const headerBytes = count * 4;
// Tile offsets followed by the original interleaved float records. Keep
// separate backing stores so the worker can transfer both without a copy.
export function unpackGrove(
  header: ArrayBuffer,
  rows: ArrayBuffer,
): Grove | undefined {
  if (
    header.byteLength !== headerBytes ||
    !rows.byteLength ||
    rows.byteLength % (4 * stride)
  )
    return;
  const offsets = new Uint32Array(header);
  if (offsets[0] !== 0 || offsets[count - 1] !== rows.byteLength / (4 * stride))
    return;
  for (let i = 1; i < count; i++) if (offsets[i] < offsets[i - 1]) return;
  return { offsets, plants: new Float32Array(rows) };
}
export async function readGrove(cache: Cache, key: string) {
  try {
    const response = await cache.match(key);
    // The production worker URL includes the hash of its placement and
    // collision code. The enclosing cache already carries the world version.
    if (!response || response.headers.get("x-generator") !== self.location.href)
      return;
    const blob = await response.blob();
    const [index, rows] = await Promise.all([
      blob.slice(0, headerBytes).arrayBuffer(),
      blob.slice(headerBytes).arrayBuffer(),
    ]);
    return unpackGrove(index, rows);
  } catch {
    return;
  }
}
export async function storeGrove(cache: Cache, key: string, g: Grove) {
  try {
    const data = new Blob([
      g.offsets.buffer as ArrayBuffer,
      g.plants.buffer as ArrayBuffer,
    ]);
    await cache.put(
      key,
      new Response(data, { headers: { "x-generator": self.location.href } }),
    );
  } catch {
    /* Eviction or storage quota never blocks play. */
  }
}
