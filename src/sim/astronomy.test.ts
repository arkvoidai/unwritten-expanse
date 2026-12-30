import { it, expect } from "vitest";
import { solar, sunlight } from "./astronomy";
import { AtmosphereState } from "../game/world/atmosphere/AtmosphereState";
it.each([
  [6, 81, 30, 0, 90],
  [18, 81, -20, 0, 270],
  [12, 172, 30, 83.44, 180],
  [12, 355, -45, 68.44, 0],
  [12, 355, 30, 36.56, 180],
  [9, 81, 0, 45, 90],
])(
  "solar reference at %s on day %s at latitude %s",
  (hour, day, lat, el, az) => {
    const sun = solar(hour, day, lat);
    expect(Math.abs(sun.elevation - el)).toBeLessThan(0.1);
    expect(Math.abs(((sun.azimuth - az + 540) % 360) - 180)).toBeLessThan(0.1);
  },
);
it("transmission grows with elevation and remains bounded", () => {
  let prev = 0;
  for (let k = 0; k <= 100; k++) {
    const { r, g, b } = sunlight(k / 100, 1);
    expect(r <= 1 && r >= g && g >= b && b > prev).toBe(true);
    prev = b;
  }
});
it("stays continuous at ticks and midnight, pauses and scales", () => {
  const a = new AtmosphereState();
  a.setTimeOfDay(23.999);
  let last = a.current.sx;
  for (let i = 0; i < 120; i++) {
    a.advance(1 / 60);
    expect(Math.abs(a.current.sx - last)).toBeLessThan(0.001);
    last = a.current.sx;
  }
  expect(a.time).toBeCloseTo(0.03233);
  a.setTimeScale(0);
  const t = a.time;
  a.advance(5);
  expect(a.time).toBe(t);
  a.setTimeScale(1);
  a.advance(1440);
  expect(a.time).toBeCloseTo(t);
});
it("keeps sky, haze and shadow inputs coherent throughout the day", () => {
  const a = new AtmosphereState();
  for (let i = 0; i < 1440; i++) {
    a.setTimeOfDay(i / 60);
    const s = a.current;
    for (const v of [
      s.fr,
      s.fg,
      s.fb,
      s.ar,
      s.ag,
      s.ab,
      s.light,
      s.flux,
      s.exposure,
      s.moonlight,
    ])
      expect(v >= 0 && v <= 2).toBe(true);
    expect([s.fr, s.fg, s.fb]).toEqual([s.hr, s.hg, s.hb]);
  }
  a.setTimeOfDay(12);
  const { fog, flux } = a.current;
  a.setWeather({ overcast: 1 });
  expect(a.current.fog).toBeGreaterThan(fog);
  expect(a.current.flux).toBeLessThan(flux);
});
