import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { PNG } from "pngjs";
import { cold } from "../../src/game/atmosphere/mist/model";
import { random } from "../../src/sim/relief";
// Vite runs this after world:gen. Embed the packed atlas so first fog needs no request.
export function airMap() {
  const file = "public/assets/atmosphere/air.png";
  if (existsSync(file)) {
    const p = PNG.sync.read(readFileSync(file));
    if (p.width !== 256 || p.height !== 256)
      throw Error("Expected 256 square air.png");
    return p.data.toString("base64");
  }
  const load = (name: string) =>
    gunzipSync(readFileSync("public/world/" + name + ".bin"));
  const a = load("height"),
    f = load("drainage"),
    path = JSON.parse(load("channel").toString());
  const n = 2048,
    N = n * n,
    h = new Uint16Array(N);
  for (let i = 0; i < N; i++)
    h[i] = (i % n ? h[i - 1] : 0) + a[i] + 256 * a[i + N];
  const data = Buffer.alloc(256 * 256 * 4),
    rng = random(791);
  const noise = Float32Array.from({ length: 65536 }, () => rng());
  function layer(x: number, y: number, p: number) {
    const i = Math.floor(x / p),
      j = Math.floor(y / p),
      at = (u: number, v: number) =>
        noise[(u % (256 / p)) + 256 * (v % (256 / p))];
    const fade = (a: number) => a * a * (3 - 2 * a);
    const u = fade(x / p - i),
      v = fade(y / p - j);
    return (
      (1 - v) * (at(i, j) * (1 - u) + at(i + 1, j) * u) +
      v * (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u)
    );
  }
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const k = x + y * 256,
        i = 8 * x + 4 + (8 * y + 4) * n,
        z = (8 * y + 4) * 2 - 2048;
      const s = path[(z - path[0].z) / 2];
      let min = h[i],
        sum = 0,
        flow = 0;
      for (let j = -24; j <= 24; j += 8)
        for (let l = -24; l <= 24; l += 8) {
          const v =
            h[
              Math.max(0, Math.min(n - 1, 8 * y + 4 + j)) * n +
                Math.max(0, Math.min(n - 1, 8 * x + 4 + l))
            ];
          min = Math.min(min, v);
          sum += v;
        }
      for (let j = -4; j < 4; j++)
        for (let l = -4; l < 4; l++) {
          const b = i + j * n + l;
          flow = Math.max(
            flow,
            f[b] +
              256 * f[b + N] +
              65536 * f[b + 2 * N] +
              16777216 * f[b + 3 * N],
          );
        }
      data[4 * k] = 255 * cold((sum / 49 - h[i]) / 64, (h[i] - min) / 64, flow);
      data[4 * k + 1] = s
        ? 255 *
          Math.exp(-Math.max(0, Math.abs(16 * x + 8 - 2048 - s.x) - s.r) / 38)
        : 0;
      data[4 * k + 2] =
        255 *
        (0.45 * layer(x, y, 32) +
          0.26 * layer(x, y, 16) +
          0.16 * layer(x, y, 8) +
          0.09 * layer(x, y, 4) +
          0.04 * layer(x, y, 2));
      const mean =
        (noise[(k + 1) % 65536] +
          noise[(k + 65535) % 65536] +
          noise[(k + 256) % 65536] +
          noise[(k + 65280) % 65536]) /
        4;
      data[4 * k + 3] = Math.max(
        0,
        Math.min(255, 128 + 255 * (noise[k] - mean)),
      );
    }
  // Encode planes independently. The high-pass jitter tile repeats at 32px.
  const planes = Buffer.alloc(3 * 65536 + 1024);
  for (let i = 0; i < 65536; i++) {
    planes[i] = data[i * 4];
    planes[65536 + i] = data[i * 4 + 1];
    planes[131072 + i] = data[i * 4 + 2] - (i ? data[i * 4 - 2] : 0);
    if (i < 1024) planes[196608 + i] = data[i * 4 + 3];
  }
  return planes.toString("base64");
}
