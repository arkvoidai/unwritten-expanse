import { expect, it } from "vitest";
import {
  bake,
  weights,
  dither,
  exposure,
  plan,
  sacrifice,
  enabled,
} from "./grade";
it("keeps every LUT channel monotone across adjacent grid points", () => {
  for (let j = 0; j < 4; j++) {
    const a = bake(j);
    for (const [channel, step] of [1, 256, 16].entries()) {
      for (let i = 0; i < 4096; i++)
        if (
          Math.floor(i / step) % 16 !== 15 &&
          a[i * 4 + channel] >= a[(i + step) * 4 + channel]
        )
          throw Error("non-monotone");
    }
  }
  for (let i = 0; i < 100; i++) {
    const a = weights(i / 100, i / 120),
      b = weights((i + 1) / 100, (i + 1) / 120);
    expect(a.reduce((n, x) => n + x, 0)).toBeCloseTo(1);
    expect(Math.max(...a.map((v, k) => Math.abs(v - b[k])))).toBeLessThan(0.02);
  }
});
it("bounds exposure and quantisation noise", () => {
  expect([exposure(-1), exposure(1.05), exposure(3)]).toEqual([0.96, 1, 1.06]);
  expect(dither(1) - dither(0)).toBeCloseTo(1 / 255);
});
it("guards depth, float and multisampling and drops optional work in order", () => {
  expect(plan("low", true, true, true, 4).ao).toBe(0);
  expect(plan("medium", true, true, true, 4).ao).toBe(0.25);
  expect(plan("high", true, true, true, 4).msaa).toBe(1);
  expect(plan("high", false, true, true, 4).msaa).toBe(4);
  expect(plan("ultra", false, true, true, 4).ao).toBe(0.5);
  expect(plan("medium", true, false, false, 1).defaults.bloom).toBe(false);
  for (let i = 0; i <= 5; i++)
    expect(sacrifice.filter((p) => !enabled(p, i))).toEqual(
      sacrifice.slice(0, i),
    );
});
