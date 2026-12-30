import { test, expect } from "vitest";
import { tree } from "./botany";
import { Heightfield } from "./height";
import { lod, populate, stride, treeType, tile } from "./ecology";
test("bounded deterministic branches and crossed LODs", () => {
  for (let k = 0; k < 5; k++)
    for (let v = 0; v < 3; v++)
      for (let l = 0; l < 4; l++) {
        const m = tree(k, v, l),
          n = m.indices.length / 3;
        expect(n).toBeGreaterThanOrEqual([3000, 800, 100, 4][l]);
        expect(n).toBeLessThanOrEqual([6000, 1500, 200, 4][l]);
        expect(Math.max(...m.indices)).toBeLessThan(m.positions.length / 3);
        expect(m.positions.every((x) => Math.abs(x) < 21)).toBe(true);
        expect(m.uvs.length * 3).toBe(m.positions.length * 2);
        expect(m.positions.join()).toEqual(tree(k, v, l).positions.join());
      }
});
function field(wet: number, y = 120, s = 0.2, f = 0.1) {
  return {
    moisture: () => wet,
    at: () => y,
    flow: () => f,
    slope: () => s,
    forest: () => wet,
  } as unknown as Heightfield;
}
test("rejects river, cliff and high summit", () => {
  for (const h of [
    field(0.8, 760),
    field(0.8, 66, 0.9),
    field(0.8, 66, 0.3, 0.65),
  ])
    expect(treeType(h, 99, 99, 0)).toBe(-1);
});
test("stable packed identity, spacing, moisture and tile roundtrip", () => {
  const a = populate(field(0.8), 13, 30),
    b = populate(field(0.8), 13, 30),
    dry = populate(field(0.21), 13, 30);
  expect(
    Buffer.from(a.plants.buffer).equals(Buffer.from(b.plants.buffer)),
  ).toBe(true);
  const d = new Float32Array(a.plants.buffer.slice(0)),
    seen = new Map<number, number[]>();
  let count = 0;
  for (let t = 0; t < 1024; t++)
    for (
      let j = a.offsets[t] * stride;
      j < a.offsets[t + 1] * stride;
      j += stride
    ) {
      const x = d[j],
        z = d[j + 2];
      if (tile(x, z) !== t) throw Error("tile mismatch");
      if (d[j + 5] >= 5) continue;
      count++;
      const cell = Math.floor(x / 4) + Math.floor(z / 4) * 2048;
      for (let i = -1; i <= 1; i++)
        for (let k = -1; k <= 1; k++)
          for (const other of seen.get(cell + i * 2048 + k) ?? [])
            if (Math.hypot(x - d[other], z - d[other + 2]) < 3.5)
              throw Error("overlapping trunks");
      seen.set(cell, [j]);
    }
  expect(count).toBeGreaterThan(
    dry.plants.filter((x, i) => i % stride === 5 && x < 5).length * 1.5,
  );
});
test("retains current detail inside hysteresis", () => {
  expect([19, 21, 23].map((x) => lod(x, 0, [20, 60]))).toEqual([0, 0, 1]);
  expect([17, 19, 21].map((x) => lod(x, 1, [20, 60]))).toEqual([0, 1, 1]);
});
