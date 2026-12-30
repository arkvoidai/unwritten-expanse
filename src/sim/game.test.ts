import { it, expect } from "vitest";
import { Heightfield, height, spawn } from "./height";
import { CharacterController, safeCamera, axes, Trunks } from "./motion";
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
it("moves at walk, run and sprint speeds and lands", () => {
  for (const [b, speed] of [
    [0.4, 2],
    [1, 6],
    [1, 8.5],
  ]) {
    const p = new CharacterController((x, z) => h.at(x, z));
    for (let i = 0; i < 60; i++) p.step(0, b, 0, speed > 6, i === 0);
    expect(p.z - spawn).toBeCloseTo(speed);
    expect(p.air).toBe(false);
    expect(p.y).toBe(p.ground(p.x, p.z));
  }
});
it("slides off steep cliffs but climbs moderate hills", () => {
  for (const slope of [1, 1.3]) {
    const p = new CharacterController((x) => slope * x);
    p.step(1, 0, 0, false, false);
    expect(p.x > 0).toBe(slope === 1);
  }
});
it("stops at trunks across grid boundaries", () => {
  const t = new Trunks();
  t.add(0, spawn + 2, 0.3);
  const p = new CharacterController(() => 0, t);
  for (let i = 0; i < 60; i++) p.step(0, 1, 0, false, false);
  expect(p.z - spawn).toBeCloseTo(1.4);
});
it("keeps the orbit above terrain", () => {
  const g = (x: number, z: number) => h.at(x, z);
  for (let x = -450; x < 450; x += 3) {
    const [a, b, c] = safeCamera(g, x, g(x, 0) + 1, 0, 2, -2, -3);
    expect(b).toBeGreaterThan(g(a, c) + 0.27);
  }
});
it.each([
  ["KeyW", 0, 1],
  ["KeyA", -1, 0],
  ["KeyS", 0, -1],
  ["KeyD", 1, 0],
  ["ArrowRight", 1, 0],
  ["ArrowUp", 0, 1],
] as const)("maps %s", (key, x, z) =>
  expect(axes(new Set([key]))).toEqual([x, z]),
);
