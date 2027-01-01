import { shell } from "../../src/game/lighting/shell.ts";
import { writeFileSync } from "node:fs";
console.time("Light bake");
function hit(p, d, b) {
  let lo = 0.001,
    hi = 12;
  for (let i = 0; i < 3; i++) {
    const t = (b[i] - p[i]) / d[i],
      r = Math.abs((0.5 * b[i + 3]) / d[i]);
    lo = Math.max(lo, t - r);
    hi = Math.min(hi, t + r);
  }
  return lo < hi ? lo : 12;
}
// Sphere quadrature. The last grid slice samples the shade of the porch.
const probes = [];
for (let z = 0; z < 6; z++)
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 5; x++) {
      const p = [(x - 2) * 2.2, 0.25 + y * 1.7, (z - 2) * 2.2],
        sh = [0, 0, 0, 0];
      for (let i = 0; i < 384; i++) {
        const v = (i + 0.5) / 192 - 1,
          r = Math.sqrt(1 - v * v),
          a = (i + 0.5) * 2.399963;
        const d = [r * Math.cos(a), v, r * Math.sin(a)];
        const t = Math.min(...shell.map((b) => hit(p, d, b)));
        const energy = t === 12 ? (v > 0 ? 1 : 0.36) : 0.08 + 0.018 * t;
        sh[0] += energy / 384;
        for (let k = 0; k < 3; k++) sh[k + 1] += (2 * d[k] * energy) / 384;
      }
      probes.push(
        ...sh.map((v, i) =>
          Math.round(255 * Math.min(1, Math.max(0, i ? 0.5 + 0.5 * v : v))),
        ),
      );
    }
const cookies = [];
for (let j = 0; j < 32; j++)
  for (let i = 0; i < 32; i++) {
    const u = (i - 15.5) / 16,
      v = (j - 15.5) / 16;
    cookies.push(
      i % 8 && j % 8 ? 255 : 45,
      Math.round(255 * Math.exp(-3 * (u * u + v * v))),
      Math.round(
        166 + 65 * Math.sin(i + Math.sin(j * 2)) * Math.cos(j * 0.67 + i * 0.3),
      ),
      255,
    );
  }
writeFileSync(
  "src/game/lighting/bake.json",
  JSON.stringify({ probes, cookies }) + "\n",
);
console.timeEnd("Light bake");
