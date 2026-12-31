import { random, noise, clamp } from "./relief";
import { exclusion, regions, sample, type Cell } from "./reach";
export const width = 33,
  total = width * width;
export function payload() {
  return {
    p: new Float32Array(total * 3),
    n: new Float32Array(total * 3),
    c: new Float32Array(total * 4),
    trees: new Float32Array(96 * 5),
    count: 0,
  };
}
export type Payload = ReturnType<typeof payload>;
// Fixed rows let the fallback share the same arithmetic as the workers.
export function row(
  a: Payload,
  field: Uint16Array,
  x: number,
  z: number,
  j: number,
  step: number,
) {
  for (let i = 0; i < width; i++) {
    const X = x + i * step,
      Z = z + j * step,
      k = i + j * width,
      y = sample(field, X, Z);
    const u = sample(field, X - 8, Z) - sample(field, X + 8, Z),
      v = sample(field, X, Z - 8) - sample(field, X, Z + 8),
      length = Math.hypot(u, v, 16);
    a.p.set([X, y, Z], 3 * k);
    a.n.set([u / length, 16 / length, v / length], 3 * k);
    const r = clamp((1 - 16 / length) * 2.3 + y / 1350),
      snow = clamp((y - 850) / 280);
    const tint = 0.045 * noise(X / 62, Z / 77) + 0.03 * Math.sin(y * 0.24);
    a.c.set(
      [
        0.3 + r * 0.28 + tint + snow * 0.27,
        0.375 + r * 0.18 + tint + snow * 0.31,
        0.209 + r * 0.31 + tint + snow * 0.39,
        1,
      ],
      4 * k,
    );
  }
}
export function plant(a: Payload, cell: Cell) {
  const rand = random(cell.id * 9637 + 2551);
  const density = regions[cell.biome][4];
  const occupied = new Set<number>();
  for (let j = 0; j < 96; j++) {
    const i = 1 + Math.floor(rand() * 30),
      k = 1 + Math.floor(rand() * 30);
    const f = k * width + i,
      y = a.p[f * 3 + 1],
      x = a.p[f * 3],
      z = a.p[f * 3 + 2];
    if (
      exclusion(cell, x, z) ||
      occupied.has(f) ||
      y > 711 ||
      a.n[f * 3 + 1] < 0.82 ||
      rand() > density + 0.22 * noise(x / 60, z / 60)
    )
      continue;
    occupied.add(f);
    a.trees.set([x, y, z, 0.6 + rand() * 0.77, rand() * 6.28], a.count++ * 5);
  }
}
