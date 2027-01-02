import { it, expect } from "vitest";
import { cold, cover, budget, density, column, project } from "./model";
it("integrates uphill, downhill and horizontal rays", () => {
  for (const [a, b] of [
    [10, 250],
    [600, 5],
    [40, 40],
    [5, 5.01],
  ]) {
    let sum = 0;
    for (let i = 0; i < 4096; i++)
      sum += Math.exp((45 - a - ((b - a) * (i + 0.5)) / 4096) / 58);
    expect(column(a, b)).toBeCloseTo(sum / 4096, 5);
  }
});
it("pools cold humid air in concavities and bounds the field", () => {
  const p = cold(5, 2, 600);
  expect(p).toBeGreaterThan(cold(-3, 39, 8));
  const sample = (y: number) => density(y, p, 0.5, 0.6, 0.7);
  expect(sample(90)).toBe(sample(90));
  expect(sample(40)).toBeGreaterThan(sample(90));
  expect(sample(-90)).toBe(1);
  expect([cover(-2), cover(0), cover(2)]).toEqual([0, 0.33, 1]);
});
it("sheds effects in order and limits phone particles and steps", () => {
  const b = (n: number) => budget(false, false, n);
  expect(b(1).droplets).toBe(false);
  expect(b(2).particles).toBeLessThan(b(1).particles);
  expect(b(3).divisor).toBe(2 * b(2).divisor);
  expect(b(4).steps).toBeLessThan(b(3).steps);
  expect(b(4).detail).toBe(true);
  expect(b(5).detail).toBe(false);
  expect(b(0).particles + 390 + 142).toBeLessThan(800);
  expect(b(0).steps).toBeLessThanOrEqual(12);
  expect(budget(false, true, 0).steps).toBe(0);
  expect(project(0.3, -0.3, 1)).toEqual({ u: 0.65, v: 0.35, visible: true });
  expect(project(0, 0, -1).visible).toBe(false);
});
