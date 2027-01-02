import { it, expect } from "vitest";
import { plans, scatter, validate, type Site } from "./sites";
import { compose, proxies, navigation } from "./kit";
import { ashlar } from "./stone";
import { Space } from "../../sim/space";
import { CharacterController } from "../../sim/motion";
import { trace } from "../../sim/scenario";
const site: Site = {
  x: 0,
  z: 0,
  y: 30,
  id: "test",
  kind: "building",
  halfX: 11,
  halfZ: 11,
  age: 0.8,
  damage: 0.6,
  seed: 932,
  plan: 0,
  slope: 0.1,
  wet: 0.57,
};
it("checks transforms, tags and module names", () => {
  expect(plans.length).toBe(5);
  for (const m of [
    ["temple", 0, 0, 0, 0],
    ["wall", 1, 2, 3, 4],
    ["pier", 0, Infinity, 0, 0],
  ])
    expect(() => validate({ ...plans[0], modules: [m] })).toThrow();
  expect(() => validate({ ...plans[0], tags: ["unknown"] })).toThrow();
});
it("keeps closed course bounds and repeatable, descending mass under damage", () => {
  for (const detail of [true, false]) {
    const g = ashlar(detail);
    expect(Math.max(...g.positions.map(Math.abs))).toBeLessThanOrEqual(0.5);
    expect(g.normals.every(Number.isFinite)).toBe(true);
    expect(Math.max(...g.indices)).toBeLessThan(g.positions.length / 3);
  }
  for (let plan = 0; plan < 5; plan++) {
    let previous = Infinity;
    for (const damage of [0, 0.25, 0.5, 0.75, 1]) {
      const model = compose({ ...site, plan, damage });
      expect(model).toEqual(compose({ ...site, plan, damage }));
      const mass = model.blocks.reduce((n, b) => n + b.w * b.h * b.d, 0);
      expect(mass).toBeLessThanOrEqual(previous + 0.0001);
      previous = mass;
      for (const b of model.blocks) {
        expect(
          Math.max(Math.abs(b.x) + b.w / 2, Math.abs(b.z) + b.d / 2),
        ).toBeLessThanOrEqual(11);
        if (b.module === "fallen")
          expect(Math.abs(b.y - b.h / 2 - site.y)).toBeLessThan(0.1);
      }
    }
  }
});
it("covers standing blocks and allows the processional route at maximum damage", () => {
  const s = { ...site, plan: 1, damage: 1 };
  const { blocks } = compose(s),
    shapes = proxies(blocks),
    space = new Space();
  for (const b of shapes) space.addCollider(b);
  for (const b of blocks)
    expect(space.queryCapsule(b.x, b.y - 0.05, b.z, 0.04, 0.1)).toBeDefined();
  const grid = navigation(s, shapes);
  for (let j = 1; j < 29; j++)
    expect(
      Math.abs(grid[j * 41 + 20] - grid[(j - 1) * 41 + 20]),
    ).toBeLessThanOrEqual(4);
  const p = new CharacterController(() => s.y, space);
  p.x = 0;
  p.z = -10;
  p.y = s.y;
  const path = trace(p, 130, (i) => (i.b = 1));
  expect(path.at(-1)!.z).toBeGreaterThan(1.5);
  expect(path.at(-1)!.y).toBeCloseTo(32.4, 1);
  for (const b of shapes) space.removeCollider(b);
  expect(space.cells.size).toBe(0);
});
it("keeps 30 seeded benches clear of hazards and separated", () => {
  const generate = () =>
    scatter(
      932,
      (x, z) => 100 + 0.05 * x + 0.03 * z,
      () => 0.6,
      [{ x: 48, z: -192 }],
    );
  const all = generate();
  expect(all).toEqual(generate());
  expect(all).toHaveLength(30);
  for (const [i, s] of all.entries()) {
    expect(s.slope).toBeLessThan(0.4);
    expect(Math.hypot(s.x - 48, s.z + 192)).toBeGreaterThanOrEqual(52);
    for (const b of all.slice(i + 1))
      expect(Math.hypot(s.x - b.x, s.z - b.z)).toBeGreaterThanOrEqual(350);
  }
});
it("queries the rotated stone rather than the empty corner of its hash bounds", () => {
  const world = new Space(),
    v = Math.SQRT1_2;
  world.addCollider({
    kind: "box",
    x: 0,
    z: 0,
    bottom: 0,
    top: 2,
    halfX: 2,
    halfZ: 2,
    frame: { c: v, s: v, w: 2, d: 0.2, ramp: false },
  });
  expect(world.queryCapsule(0.9, 0, 0.9, 0.22, 1.75)).toBeUndefined();
  expect(world.queryCapsule(0.9, 0, -0.9, 0.22, 1.75)).toBeDefined();
  expect(world.queryRay(0.9, 1, 0.9, 0, 0, -2)).toBeCloseTo(
    (1.8 - 0.2 / v) / 2,
    4,
  );
});
