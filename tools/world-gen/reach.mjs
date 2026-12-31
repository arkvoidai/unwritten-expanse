import { regions, manifest, region } from "../../src/sim/reach.ts";
import { noise, clamp } from "../../src/sim/relief.ts";
import { relief, erode } from "./generate.mjs";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
export function extend(plan, stations, save) {
  const n = 1025,
    p = { ...plan, rimStart: 9000, droplets: 165000 };
  const a = new Float32Array(n * n);
  for (let i = 0; i < a.length; i++) {
    const x = ((i % n) - 512) * 8,
      z = (((i / n) | 0) - 512) * 8,
      d = Math.max(Math.abs(x), Math.abs(z));
    if (d < 1480) continue;
    const phase = (Math.atan2(z, x) * 3) / Math.PI + 6;
    const j = Math.floor(phase) % 6,
      k = (j + 1) % 6,
      t = clamp(((phase % 1) - 0.35) / 0.3);
    const profile = (r) => {
      const [, base, amp] = regions[r + 1];
      const u = (x * Math.cos(r) + z * Math.sin(r)) * (1 + 0.18 * r);
      const v = z * Math.cos(r) - x * Math.sin(r);
      const ridge = 1 - Math.abs(noise(u / 253 + noise(v / 220, r), v / 609));
      const h = relief(0.69 * u, 0.65 * v, p);
      return (
        base +
        amp *
          (0.49 * ridge ** 2 + (0.69 * h) / 750 + 0.09 * noise(x / 58, z / 71))
      );
    };
    const height = profile(j) * (1 - t) + profile(k) * t;
    const wall = clamp((d - 3770 + 40 * noise(x / 200, z / 177)) / 174);
    a[i] = height + wall * wall * (3 - 2 * wall) * 470;
  }
  erode(a, n, p);
  const raw = Uint16Array.from(a, (v) => Math.round(clamp(v, 0, 1960) * 32));
  // Pin fine-cell boundaries to the resident triangulation, exactly in u16.
  for (let i = 0; i < n; i += 32)
    for (const [base, stride] of [
      [i * n, 1],
      [i, n],
    ]) {
      for (let k = 0; k < n; k += 4)
        raw[base + k * stride] = (raw[base + k * stride] + 2) & ~3;
      for (let k = 0; k < n - 1; k += 4) {
        const a = base + k * stride;
        for (let f = 1; f < 4; f++)
          raw[a + f * stride] =
            raw[a] + ((raw[a + 4 * stride] - raw[a]) * f) / 4;
      }
    }
  save("reach.bin", gzipSync(raw));
  const marks = JSON.parse(readFileSync("world/landmarks.json"));
  return {
    extent: 4096,
    step: 8,
    cells: manifest(
      marks,
      stations,
      JSON.parse(readFileSync("world/stamps.json")),
    ),
  };
}
