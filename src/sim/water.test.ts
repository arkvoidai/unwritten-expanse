import { expect, it } from "vitest";
import { Water, Station } from "./water";
import { CharacterController, Intent } from "./motion";
const path: Station[] = Array.from({ length: 30 }, (_, j) => ({
  x: 0,
  z: 2 * j - 30,
  y: 10,
  r: 12,
  speed: 0,
  type: "lake",
  depth: 3,
}));
const g = (x: number) => 7 + Math.abs(x) / 4;
const water = new Water(path, g);
it("samples dry banks, flat water and the local bed", () => {
  expect(water.sample(0, 0)).toMatchObject({
    isWater: true,
    depth: 3,
    surfaceY: 10,
    type: "lake",
  });
  expect(water.depthAt(10, 0)).toBe(0.5);
  expect(water.isWater(13, 0)).toBe(false);
  expect(water.isWater(0, -31)).toBe(false);
});
it("wades, swims, dives, surfaces and walks out", () => {
  const p = new CharacterController(g, undefined, water),
    i = new Intent();
  p.x = -13;
  p.z = 0;
  p.y = g(p.x);
  i.a = 1;
  const states = new Set();
  for (let j = 0; j < 230; j++) {
    p.step(i);
    states.add(p.state);
  }
  expect(states.has("wading")).toBe(true);
  expect(p.state).toBe("swimming");
  expect(p.y).toBe(10);
  i.a = 0;
  i.sprint = true;
  for (let j = 0; j < 60; j++) p.step(i);
  expect(p.y).toBeLessThan(9.5);
  i.held = true;
  for (let j = 0; j < 60; j++) p.step(i);
  expect(p.y).toBe(10);
  i.held = false;
  i.sprint = false;
  i.a = 1;
  for (let j = 0; j < 360; j++) p.step(i);
  expect(p.state).toBe("grounded");
  expect(p.y).toBeCloseTo(g(p.x));
});
it("keeps separate entry and exit thresholds", () => {
  const p = new CharacterController(g, undefined, water),
    i = new Intent();
  p.z = 0;
  for (const [d, state] of [
    [1.1, "wading"],
    [1.24, "swimming"],
    [1.05, "swimming"],
    [0.91, "wading"],
  ] as const) {
    p.x = (3 - d) * 4;
    p.y = p.state === "swimming" ? 10 : g(p.x);
    p.step(i);
    expect(p.state).toBe(state);
  }
});
it("idle drift follows the downhill tangent", () => {
  const current = new Water(
    path.map((s) => ({
      ...s,
      x: s.z * 0.5,
      speed: 2,
      y: s.y + s.z * 0.01,
      type: "river",
    })),
    g,
  );
  const p = new CharacterController(g, undefined, current);
  p.z = 0;
  p.y = 10;
  p.step(new Intent());
  expect(p.vz).toBeLessThan(0);
  expect(p.vx / p.vz).toBeCloseTo(0.5);
});
