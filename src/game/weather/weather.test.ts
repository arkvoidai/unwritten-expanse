import { describe, expect, it } from "vitest";
import {
  WeatherDirector,
  flash,
  canStrike,
  thunderDelay,
  reservoir,
  sheltered,
  temperature,
  windGain,
} from "./Director";
import { Water } from "../../sim/water";
const p = { x: 0, y: 150, z: -246 };
describe("highland weather", () => {
  it("reconstructs the same forecast across midnight and independent observers", () => {
    const a = new WeatherDirector(),
      b = new WeatherDirector();
    for (const time of [7, 7.35, 11.5, 14.2, 18, 23.9, 24.5]) {
      const s = a.getForecast(time - 7, p);
      expect(b.update(time, p, 0)).toMatchObject(s);
    }
    expect(a.at(p, 7).kind).toBe("clear");
    expect(a.at(p, 7).intensity).toBe(0);
  });
  it("keeps cloud motion and wetness continuous and dries faster in sun", () => {
    const d = new WeatherDirector();
    for (let i = 0; i < 72; i++) {
      const t = i / 3;
      const s = d.at(p, t),
        n = d.at(p, t + 0.5 / 3600);
      expect(Math.abs(n.cloudCoverage - s.cloudCoverage)).toBeLessThan(0.02);
      expect(Math.abs(n.wetness - s.wetness)).toBeLessThan(0.02);
    }
    expect(reservoir(1, 0, 120, 90, 240)).toBeLessThan(
      reservoir(1, 0, 120, 90, 850),
    );
    d.force("storm");
    let last = 0;
    for (let i = 0; i < 180; i++) {
      const s = d.update(7, p, 1 / 60);
      expect(Math.abs(s.intensity - last)).toBeLessThan(0.02);
      last = s.intensity;
    }
    expect(last).toBeGreaterThan(0.5);
  });
  it("limits lightning, shortens the accessible peak and delays thunder", () => {
    expect(canStrike(17.99)).toBe(false);
    expect(canStrike(18)).toBe(true);
    expect(thunderDelay(686)).toBe(2);
    for (let i = 0; i < 100; i++) {
      const age = i / 100;
      expect(flash(age, true)).toBeLessThan(0.05);
      expect(flash(age, false)).toBeLessThanOrEqual(0.28);
      if (age >= 0.32) expect(flash(age, false)).toBe(0);
    }
  });
  it("distinguishes eaves, canopy, cave and open slopes, cools with height and limits wind", () => {
    expect(sheltered(0, 154, -265, 0)).toBe(1);
    expect(sheltered(20, 154, -265, 0)).toBe(0);
    expect(sheltered(20, 154, -265, 0.99)).toBe(1);
    expect(sheltered(20, 154, -265, 0, true)).toBe(1);
    expect(temperature(5, 901)).toBeLessThan(temperature(5, 900));
    expect(windGain(10)).toBeGreaterThan(windGain(2));
    expect(windGain(40)).toBeLessThan(3);
  });
  it("raises the same surface used for swimming and restores the base current", () => {
    const water = new Water(
      [0, 2].map((z) => ({
        x: 0,
        z,
        y: 2,
        r: 4,
        depth: 2,
        speed: 2,
        type: "river" as const,
      })),
      () => 0,
    );
    water.runoff = 1;
    expect(water.sample(0, 1)).toMatchObject({
      surfaceY: 2.22,
      flowSpeed: 2.8,
    });
    water.runoff = 0;
    expect(water.sample(0, 1)).toMatchObject({ surfaceY: 2, flowSpeed: 2 });
  });
});
