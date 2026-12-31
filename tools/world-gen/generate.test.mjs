import { it, expect } from "vitest";
import { createHash } from "node:crypto";
import { generate, erode } from "./generate.mjs";
import plan from "./plan.json";
import { decode, Heightfield } from "../../src/sim/height";
import { parentY, selectTiles } from "../../src/sim/lod";
const n = 128,
  p = { ...plan, droplets: 5000 },
  a = generate(n, p);
it("reproduces the same seeded survey", () => {
  const digest = (g) =>
    createHash("sha256")
      .update(g.q)
      .update(Buffer.concat(g.maps))
      .digest("hex");
  expect(digest(a)).toBe(digest(generate(n, p)));
  expect(digest(a)).not.toBe(digest(generate(n, { ...p, seed: 19 })));
});
it("transfers sediment without runaway relief or mass loss", () => {
  const h = Float32Array.from(a.q, (y) => y / 64);
  const sum = () => h.reduce((a, b) => a + b, 0),
    before = sum(),
    max = Math.max(...h);
  erode(h, n, p);
  expect(Math.abs(sum() - before) / before).toBeLessThan(0.00001);
  expect(Math.min(...h)).toBeGreaterThan(0);
  expect(Math.max(...h)).toBeLessThan(max + 4);
});
it("keeps masks in range and accumulates strictly downhill", () => {
  for (const map of a.maps)
    expect(map.every((v) => v >= 0 && v <= 255)).toBe(true);
  let edges = 0;
  a.down.forEach((d, k) => {
    if (d < 0) return;
    edges++;
    if (
      a.q[d] >= a.q[k] ||
      a.flow[d] <= a.flow[k] ||
      a.maps[2][d] < a.maps[2][k]
    )
      throw Error("reversed flow");
  });
  expect(edges).toBeGreaterThan(n * n * 0.8);
});
it("samples packed heights and channels bilinearly", () => {
  const bytes = new Uint8Array(n * n * 2);
  a.q.forEach((v, k) => {
    const d = v - (k % n ? a.q[k - 1] : 0);
    bytes[k] = d;
    bytes[k + n * n] = d >> 8;
  });
  const { data, maps } = decode(bytes, Buffer.concat(a.maps), n);
  const h = new Heightfield(data, maps);
  for (let k = 0; k < data.length; k += 31) {
    const x = (k % n) * 2 - n,
      z = Math.floor(k / n) * 2 - n;
    expect(h.at(x, z)).toBe(a.q[k] / 64);
    expect(h.moisture(x, z)).toBe(a.maps[3][k] / 255);
    expect(h.flow(x, z)).toBe(a.maps[2][k] / 255);
    if (k % n < n - 1) expect(h.at(x + 1, z)).toBe((a.q[k] + a.q[k + 1]) / 128);
  }
});
it("covers the entire world with balanced, continuous LOD edges", () => {
  const h = { at: (x, z) => Math.sin(x * 0.1) + Math.cos(z * 0.03) };
  for (const f of [1.5, 2]) {
    const px = 13,
      pz = -241,
      tiles = [...selectTiles(px, pz, f).values()];
    expect(tiles.reduce((s, t) => s + t.w ** 2, 0)).toBe(4096 ** 2);
    let hits = 0;
    for (const t of tiles)
      for (const b of tiles) {
        if (t.w >= b.w) continue;
        const vertical =
          (t.x + t.w === b.x || b.x + b.w === t.x) &&
          t.z >= b.z &&
          t.z < b.z + b.w;
        const horizontal =
          (t.z + t.w === b.z || b.z + b.w === t.z) &&
          t.x >= b.x &&
          t.x < b.x + b.w;
        if (!vertical && !horizontal) continue;
        hits++;
        expect(b.w).toBe(t.w * 2);
        const s = t.w / 32;
        for (let i = 0; i <= 32; i++) {
          const x = vertical ? Math.max(t.x, b.x) : t.x + i * s,
            z = vertical ? t.z + i * s : Math.max(t.z, b.z);
          const dist = Math.max(Math.abs(x - px), Math.abs(z - pz));
          expect(dist).toBeGreaterThanOrEqual(2 * f * t.w);
          expect(dist).toBeLessThanOrEqual((f + 1) * b.w);
          const adj = (i % 2) * s;
          expect(
            parentY(h, x, z, vertical ? 0 : i, vertical ? i : 0, s, h.at(x, z)),
          ).toBeCloseTo(
            (h.at(x - (vertical ? 0 : adj), z - (horizontal ? 0 : adj)) +
              h.at(x + (vertical ? 0 : adj), z + (horizontal ? 0 : adj))) /
              2,
          );
        }
      }
    expect(hits).toBeGreaterThan(10);
  }
});

import { expand } from "../../src/sim/survey";
it("restores all seven layers exactly from folded elevations and drainage counts", () => {
  const size = n * n,
    folds = new Uint8Array(size * 2),
    counts = new Uint8Array(size * 4);
  const delta = (i) => a.q[i] - (i % n ? a.q[i - 1] : 0);
  for (let i = 0; i < size; i++) {
    const d = delta(i) - (i < n ? 0 : delta(i - n));
    folds[i] = d;
    folds[i + size] = d >> 8;
    for (let j = 0; j < 4; j++) counts[i + j * size] = a.flow[i] >>> (8 * j);
  }
  expect(Buffer.concat(a.maps).equals(expand(folds, counts, n))).toBe(true);
});
