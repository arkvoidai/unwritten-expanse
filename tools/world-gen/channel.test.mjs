import { expect, it } from "vitest";
import { carve, channel } from "./channel.mjs";
it("carves a continuous small-grid bank profile", () => {
  const n = 64,
    q = new Uint16Array(n * n).fill(64 * 14);
  carve(
    q,
    n,
    Array.from({ length: 17 }, (_, i) => ({
      x: 0,
      z: i * 2 - 16,
      y: 12,
      r: 10,
      depth: 2,
    })),
  );
  const j = (n * n) / 2 + n / 2;
  expect(q[j] / 64).toBeCloseTo(10, 0);
  expect(q[j + 5] / 64).toBeCloseTo(12, 0);
  for (let k = -15; k < 15; k++)
    expect(Math.abs(q[j + k] - q[j + k + 1]) / 64).toBeLessThan(1.4);
});
it("resolves sinks without an uphill surface and places a 68 m drop", () => {
  const n = 256,
    q = new Uint16Array(n * n),
    flow = new Uint32Array(n * n);
  const path = channel(q, n, flow, []);
  for (let i = 1; i < path.length; i++)
    expect(path[i].y).toBeGreaterThanOrEqual(path[i - 1].y);
  expect(
    path.find((p) => p.z === 154).y - path.find((p) => p.z === 144).y,
  ).toBeCloseTo(67.85);
});
