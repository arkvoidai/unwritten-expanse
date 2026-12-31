import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

// Ship a small pyramid from the same sculpted survey as the full mesh.
// The inner 192 metres retain exact Q10.6 heights, including the trail.
export function arrival() {
  const delta = gunzipSync(readFileSync("public/world/height.bin"));
  const n = 2048,
    field = new Uint16Array(n * n);
  for (let i = 0; i < field.length; i++)
    field[i] = (i % n ? field[i - 1] : 0) + delta[i] + 256 * delta[i + n * n];
  const bytes = [];
  for (const [radius, stride, unit] of [
    [48, 1, 1],
    [56, 4, 256],
    [32, 30, 256],
  ]) {
    for (let j = -radius; j <= radius; j++)
      for (let i = -radius; i <= radius; i++) {
        const x = Math.min(2047, Math.max(0, 1024 + i * stride)),
          z = Math.min(2047, Math.max(0, 901 + j * stride));
        const v = field[x + n * z];
        if (unit === 1) bytes.push(v & 255, v >> 8);
        else bytes.push(Math.min(255, Math.round(v / unit)));
      }
  }
  return Buffer.from(bytes).toString("base64");
}
