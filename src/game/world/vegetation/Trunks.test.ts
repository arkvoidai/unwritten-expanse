import { test, expect } from "vitest";
import { Trunks } from "./Trunks";
test("tile registration, seam overlap and unload preserve other colliders", () => {
  const records = {
    plants: new Float32Array([
      127.95, 6, 1, 1, 0, 0, 0, 1, 0.9, 0.02, 99, 8, 1, 1, 0, 10, 1, 1, 1, 0,
      131, 4, 1, 1, 0, 3, 1, 1, 1, 0,
    ]),
    offsets: new Uint32Array([0, 2, 3]),
  };
  const t = new Trunks(records);
  t.sync(0, true);
  t.sync(1, true);
  t.sync(0, true);
  expect(t.active[0]).toHaveLength(2);
  expect(t.space.queryCapsule(128.12, 6, 1, 0.32, 1.75)?.kind).toBe("cylinder");
  expect(t.space.queryCapsule(100, 8, 1, 0.32, 1.75)?.kind).toBe("box");
  expect(t.space.queryRay(126, 7, 1, 6, 0, 0, 0.2)).toBeLessThan(0.33);
  t.sync(0, false);
  expect(t.space.queryCapsule(128.12, 6, 1, 0.32, 1.75)).toBeUndefined();
  expect(t.space.queryCapsule(131, 4, 1, 0.32, 1.75)?.kind).toBe("cylinder");
  t.sync(1, false);
  expect(t.space.cells.size).toBe(0);
});
test("a dense tile takes bounded steps to load and unload", () => {
  const plants = new Float32Array(1000);
  for (let i = 0; i < 100; i++) {
    plants[i * 10] = i;
    plants[i * 10 + 3] = 1;
  }
  const t = new Trunks({ plants, offsets: new Uint32Array([0, 100]) });
  for (let i = 0; i < 2; i++) {
    expect(t.sync(0, true)).toBe(false);
    expect(t.active[0].length).toBe(48);
    while (!t.sync(0, true)) {}
    expect(t.active[0]).toHaveLength(100);
    expect(t.sync(0, false)).toBe(false);
    expect(t.active[0]).toHaveLength(76);
    while (!t.sync(0, false)) {}
    expect(t.space.cells.size).toBe(0);
  }
});
