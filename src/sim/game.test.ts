import { it, expect } from "vitest";
import { Heightfield, height, spawn, random } from "./height";
import { CharacterController, Intent, axes } from "./motion";
const h = new Heightfield();
it("reproduces the seed and keeps playable relief", () => {
  expect(h.data).toEqual(new Heightfield().data);
  const range =
    h.data.reduce((a, b) => Math.max(a, b)) -
    h.data.reduce((a, b) => Math.min(a, b));
  expect(range).toBeGreaterThan(250);
  expect(range).toBeLessThan(400);
});
it("shares borders across every chunk and interpolates unit normals", () => {
  for (let j = 1; j < 16; j++)
    for (let i = 0; i <= 512; i += 8) {
      const x = -512 + j * 64,
        z = i * 2 - 512;
      expect(h.at(x, z)).toBe(Math.fround(height(x, z)));
      expect(h.at(x - 0.00001, z)).toBeCloseTo(h.at(x + 0.00001, z), 3);
      expect(h.at(z, x - 0.00001)).toBeCloseTo(h.at(z, x + 0.00001), 3);
      expect(Math.hypot(...h.normal(x + 0.4, z))).toBeCloseTo(1, 6);
    }
});
import { Space } from "./space";
import { Boom } from "./orbit";
import { trace } from "./scenario";
const flat = () => 0;
it("ramps, brakes, turns and walks", () => {
  const p = new CharacterController(flat);
  const run = trace(p, 60, (i) => (i.a = 1));
  expect(run.findIndex((f) => f.speed >= 5.999)).toBe(14);
  expect(run.findIndex((f) => f.facing >= Math.PI * 0.45)).toBe(7);
  const stop = trace(p, 15, () => {});
  expect(stop.findIndex((f) => f.speed < 0.001)).toBe(8);
  expect(p.x - run[59].x).toBeCloseTo(0.4);
  expect(trace(p, 30, (i) => (i.b = 1 / 3)).at(-1)?.speed).toBeCloseTo(2);
});
it("jumps with variable apex and buffers before contact", () => {
  for (const held of [true, false]) {
    const path = trace(new CharacterController(flat), 65, (i, t) => {
      i.jump = t === 0;
      i.held = held;
    });
    const apex = Math.max(...path.map((f) => f.y));
    expect(apex).toBeCloseTo(held ? 1.2 : 0.26, 1);
    if (held) expect(path.findIndex((f) => f.state === "landing")).toBe(41);
  }
  for (const tick of [34, 36]) {
    const path = trace(new CharacterController(flat), 50, (i, t) => {
      i.jump = t === 0 || t === tick;
      i.held = true;
    });
    expect(path[42].jumped).toBe(tick === 36);
  }
});
it("allows coyote jumps only during grace", () => {
  for (const t of [7, 8]) {
    const p = new CharacterController(flat);
    p.ground = () => -4;
    const path = trace(p, 12, (i, k) => {
      i.jump = k === t;
      i.held = true;
    });
    expect(path[t].jumped).toBe(t === 7);
  }
});
it("climbs 49 degrees and slides at 51", () => {
  for (const d of [49, 51]) {
    const p = new CharacterController((x) => x * Math.tan((d * Math.PI) / 180));
    trace(p, 60, (i) => (i.a = 1));
    expect(p.x).toBeCloseTo(d === 49 ? 5.3 : -1.6);
  }
});
it("crosses kerbs but stops at a thin wall, including sprint", () => {
  for (const top of [0.4, 0.41, 3]) {
    const p = new CharacterController(flat);
    const wall = p.space.addCollider({
      kind: "box",
      x: 4,
      z: spawn,
      halfX: 0.001,
      halfZ: 2,
      bottom: -1,
      top,
    });
    const path = trace(p, 90, (i) => {
      i.a = 1;
      i.sprint = true;
    });
    expect(path[40].speed).toBeCloseTo(8.5);
    expect(p.x > 4).toBe(top === 0.4);
    expect(p.space.queryRay(0, 0.2, spawn, 8, 0, 0)).toBeCloseTo(0.5);
    p.space.removeCollider(wall);
    expect(p.space.queryRay(0, 0.2, spawn, 8, 0, 0)).toBe(1);
  }
});
it("resolves a trough along a deterministic tangent", () => {
  const p = new CharacterController((x) => Math.abs(x) * 2);
  trace(p, 60, (i) => (i.a = 1));
  expect(p.z).toBeGreaterThan(spawn + 0.8);
});
it("stops at trunks and shortens camera", () => {
  const p = new CharacterController(flat);
  p.space.addCollider({
    kind: "cylinder",
    x: 0,
    z: spawn + 2,
    radius: 0.3,
    bottom: 0,
    top: 9,
  });
  trace(p, 60, (i) => (i.b = 1));
  expect(p.z - spawn).toBeCloseTo(1.45, 1);
  const b = new Boom();
  b.cast(flat, p.space, 0, 1, spawn, 0, 0, 3.5, 1 / 60);
  expect(b.z - spawn).toBeLessThan(1.5);
});
it("clears terrain for 1000 seeded poses", () => {
  const g = (x: number, z: number) => h.at(x, z),
    r = random(8),
    b = new Boom(),
    space = new Space();
  for (let j = 0; j < 1000; j++) {
    const x = r() * 1000 - 500,
      z = r() * 1000 - 500;
    b.cast(
      g,
      space,
      x,
      g(x, z) + 1,
      z,
      r() * 7 - 3.5,
      r() * 5 - 2,
      z % 3,
      1 / 60,
    );
    expect(b.y - g(b.x, b.z)).toBeGreaterThan(0.209);
  }
});
it("profiles reusable controller and camera storage", () => {
  const p = new CharacterController((x, z) => h.at(x, z)),
    b = new Boom(),
    intent = new Intent();
  const start = performance.now();
  for (let j = 0; j < 30000; j++) {
    intent.b = j % 120 < 60 ? 1 : -1;
    p.step(intent);
    b.cast(p.ground, p.space, p.x, p.y + 1, p.z, 0, 0.4, -3.5, 1 / 60);
  }
  console.log("ms per pair", (performance.now() - start) / 30000);
  expect(p.space.cells.size).toBe(0);
});
it.each([
  ["KeyW", 0, 1],
  ["KeyA", -1, 0],
  ["KeyS", 0, -1],
  ["KeyD", 1, 0],
  ["ArrowRight", 1, 0],
  ["ArrowUp", 0, 1],
] as const)("maps %s", (key, x, z) => {
  const i = new Intent();
  axes(new Set([key]), i);
  expect([i.a, i.b]).toEqual([x, z]);
});
it("scales air acceleration", () => {
  const p = new CharacterController(flat);
  const path = trace(p, 3, (i, t) => {
    i.jump = t === 0;
    i.held = true;
    i.b = 1;
  });
  expect(path[0].speed).toBeCloseTo(0.24);
});
it("traverses successive stair treads and drops into recovery", () => {
  const p = new CharacterController(flat);
  for (let k = 1; k <= 4; k++)
    p.space.addCollider({
      kind: "box",
      x: k,
      z: spawn,
      halfX: 0.5,
      halfZ: 1,
      bottom: -1,
      top: k * 0.32,
    });
  const path = trace(p, 90, (i) => (i.a = 1));
  expect(Math.max(...path.map((f) => f.y))).toBeCloseTo(1.28);
  expect(path.some((f) => f.state === "landing")).toBe(true);
});
it("restores the camera gradually after a blocking object is removed", () => {
  const b = new Boom(),
    s = new Space();
  const box = s.addCollider({
    kind: "box",
    x: 0,
    z: 2,
    bottom: 0,
    top: 3,
    halfX: 1,
    halfZ: 0.25,
  });
  b.cast(flat, s, 0, 1, 0, 0, 0, 3.5, 1 / 60);
  const prev = b.fraction;
  s.removeCollider(box);
  b.cast(flat, s, 0, 1, 0, 0, 0, 3.5, 1 / 60);
  expect(b.fraction).toBeGreaterThan(prev);
  expect(b.fraction).toBeLessThan(0.6);
});
