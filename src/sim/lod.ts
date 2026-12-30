import type { Heightfield } from "./height";
export const cells = 32;
export type Tile = { x: number; z: number; w: number };
export function selectTiles(px: number, pz: number, factor: number) {
  const leaves = new Map<number, Tile>();
  function visit(x: number, z: number, w: number) {
    const dist = Math.max(x - px, px - x - w, z - pz, pz - z - w);
    if (w > cells && dist < w * factor) {
      const a = w / 2;
      visit(x, z, a);
      visit(x + a, z, a);
      visit(x, z + a, a);
      visit(x + a, z + a, a);
    } else leaves.set(w * 2 ** 26 + (x + 2048) * 8192 + z + 2048, { x, z, w });
  }
  for (let x = -2048; x < 2048; x += 512)
    for (let z = -2048; z < 2048; z += 512) visit(x, z, 512);
  return leaves;
}
// All triangles use the NW-SE diagonal. Odd vertices converge to
// the same linear segment as the neighboring coarser mesh.
export function parentY(
  h: Heightfield,
  x: number,
  z: number,
  i: number,
  j: number,
  s: number,
  y: number,
) {
  const a = (i & 1) * s,
    b = (j & 1) * s;
  return a || b ? (h.at(x - a, z - b) + h.at(x + a, z + b)) * 0.5 : y;
}
