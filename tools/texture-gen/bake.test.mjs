import { expect, it } from "vitest";
import { bake, normal } from "./field.mjs";
import { frond, mip } from "./foliage.mjs";
import { createHash } from "node:crypto";
import { ids, surfaces, fit, cost } from "../../src/game/materials/registry";
it("repeats both borders of all seven channels", () => {
  for (let i = 0; i < ids.length; i++) {
    const n = 41,
      a = bake(i, n);
    let max = 0;
    for (let j = 0; j < n; j++)
      for (let k = 0; k < 7; k++) {
        max = Math.max(
          max,
          Math.abs(a[j * 7 + k] - a[(j + n * (n - 1)) * 7 + k]),
          Math.abs(a[j * n * 7 + k] - a[(j * n + n - 1) * 7 + k]),
        );
      }
    expect(max, ids[i]).toBeLessThanOrEqual(1);
    for (let j = 0; j < n * n; j++)
      if (a[j * 7 + 4] < 40 || a[j * 7 + 5] < 24 || a[j * 7 + 6] !== 0)
        throw Error(ids[i]);
  }
});
it("reproduces a seed and differentiates another", () => {
  const hash = (s) =>
    createHash("sha256")
      .update(bake(2, 32, s))
      .digest("hex");
  expect(hash(8)).toEqual(hash(8));
  expect(hash(7)).not.toEqual(hash(8));
});
it("reconstructs a unit ramp normal", () => {
  const n = normal(-1, 1, 0, 0, 0.5);
  expect(n[0]).toBeCloseTo(-Math.SQRT1_2);
  expect(n[1]).toBe(0);
  expect(n[2]).toBeCloseTo(Math.SQRT1_2);
});
it("maintains cutout coverage", () => {
  for (let i = 0; i < 6; i++) {
    let a = Uint8ClampedArray.from(
      { length: 256 ** 2 },
      (_, k) =>
        255 *
        (0.5 + frond(i, (k % 256) / 255 - 0.5, (k >> 8) / 255 - 0.5) * 42),
    );
    const coverage = () => a.filter((x) => x >= 128).length / a.length;
    const start = coverage();
    for (let n = 256; n >= 32; n /= 2) {
      a = mip(a, n);
      expect(Math.abs(coverage() - start)).toBeLessThan(0.035);
    }
  }
});
it("reserves full mip chains and reduces resolution before material complexity", () => {
  for (const id of ids)
    expect(Object.keys(surfaces[id].tiers)).toEqual(["low", "medium", "high"]);
  expect(fit("high", cost("high"))).toBe("high");
  expect(fit("high", cost("high") - 1)).toBe("medium");
  expect(fit("high", cost("medium") - 1)).toBe("low");
});
