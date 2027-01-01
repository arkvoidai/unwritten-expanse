import { it, expect } from "vitest";
import {
  LightManager,
  interior,
  irradiance,
  flame,
  score,
  flickers,
  Light,
  landing,
  deck,
} from "./LightManager";
import bake from "./bake.json";
const light = (z: number): Light => ({
  x: 0,
  y: 1,
  z,
  category: "lantern",
  power: 4,
  preset: "oil",
  importance: 1,
});
it("ranks by distance, projection, power and importance", () => {
  const s = (l: Light) => score(l, 0, 1, 0, 0);
  expect(s(light(2))).toBeGreaterThan(s(light(-2)));
  expect(s(light(2))).toBeGreaterThan(s(light(6)));
  expect(s({ ...light(6), importance: 100 })).toBeGreaterThan(s(light(2)));
  expect(s(light(38))).toBe(0);
});
it("retains incumbents, fades before reassignment and respects cap", () => {
  const m = new LightManager(1),
    a = m.add(light(3)),
    b = m.add(light(3.1));
  const step = () => m.update(0.05, 0, 1, 0, 0);
  for (let i = 0; i < 10; i++) step();
  b.z = 2.95;
  step();
  expect(m.slots[0].light).toBe(a);
  b.z = 1;
  step();
  expect(m.slots[0].gain).toBeCloseTo(0.85);
  for (let i = 0; i < 10; i++) step();
  expect(m.slots[0].light).toBe(b);
  const phone = new LightManager(4);
  for (let i = 0; i < 40; i++) phone.add(light(i));
  for (let i = 0; i < 80; i++) {
    phone.update(0.01, 0, 1, i * 0.5, 0);
    const assigned = phone.slots.map((s) => s.light).filter(Boolean);
    expect(new Set(assigned).size).toEqual(assigned.length);
    expect(assigned.length).toBeLessThanOrEqual(4);
  }
});
it("bounds all flame curves", () => {
  for (const preset of Object.keys(flickers) as Light["preset"][]) {
    const l = { ...light(1), preset };
    for (let i = 0; i < 500; i++)
      expect(Math.abs(flame(l, i * 0.03) - 1)).toBeLessThanOrEqual(
        flickers[preset],
      );
  }
});
it("decodes constant and directional first order irradiance", () => {
  expect(irradiance([0.4, 0, 0, 0], 0, 1, 0)).toBe(0.4);
  expect(irradiance([0.4, 0, 0.3, 0], 0, -1, 0)).toBeCloseTo(0.1);
  expect(bake.probes).toHaveLength(5 * 3 * 6 * 4);
  expect(bake.probes[4 * (2 + 5 * 1 + 15 * 5)]).toBeGreaterThan(
    bake.probes[4 * (2 + 5 * 1 + 15 * 2)],
  );
});
it("blends doorway and keeps risers walkable", () => {
  expect(interior(0, 154, -271)).toBe(1);
  expect(interior(0, 154, -263)).toBe(0);
  for (let z = -269; z < -264; z += 0.01)
    expect(
      Math.abs(interior(0, 154, z) - interior(0, 154, z + 0.01)),
    ).toBeLessThan(0.012);
  for (let z = -259; z < -251.02; z += 0.01)
    expect(Math.abs(landing(0, z) - landing(0, z + 0.01))).toBeLessThan(0.19);
  expect(landing(0, -271)).toBe(deck);
});
