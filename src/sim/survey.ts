import { noise, clamp } from "./relief.ts";
const smooth = (t: number) => t * t * (3 - 2 * t);
// Lossless on the wire: store the drainage counts and derive all seven
// survey layers with the same function used by the offline generator.
export function layers(
  q: Uint16Array,
  n: number,
  flow: Uint32Array | Uint8Array,
  packed?: Uint8Array,
) {
  const size = n * n;
  // Direct views avoid a second 28 MiB copy of the maps on mobile.
  const maps = Array.from({ length: 7 }, (_, i) =>
    packed ? packed.subarray(i * size, (i + 1) * size) : new Uint8Array(size),
  );
  const planar = flow instanceof Uint8Array;
  const byte = (x: number) => Math.round(clamp(x) * 31) * 8;
  const runoff = Float64Array.from({ length: 4096 }, (_, i) =>
    clamp(Math.log2(i) / 20),
  );
  for (let k = 0; k < size; k++) {
    const x = ((k % n) - n / 2) * 2,
      z = (Math.floor(k / n) - n / 2) * 2;
    const a = x === -n ? k : k - 1,
      b = x === n - 2 ? k : k + 1,
      c = z === -n ? k : k - n,
      d = z === n - 2 ? k : k + n;
    const s =
      (Math.atan(Math.sqrt((q[a] - q[b]) ** 2 + (q[c] - q[d]) ** 2) / 256) *
        2) /
      Math.PI;
    const curve = (q[a] + q[b] + q[c] + q[d] - 4 * q[k]) / 256;
    const count = planar
      ? (flow[k] |
          (flow[k + size] << 8) |
          (flow[k + 2 * size] << 16) |
          (flow[k + 3 * size] << 24)) >>>
        0
      : flow[k];
    const f =
        count < runoff.length ? runoff[count] : clamp(Math.log2(count) / 20),
      y = q[k] / 64;
    const wet =
      0.43 +
      0.58 * f +
      0.37 * smooth(clamp((f - 0.35) * 3)) -
      s * 0.29 +
      curve * 0.1 +
      0.22 * noise(x / 72, z / 76) +
      0.085 * noise(x / 18, z / 17);
    maps[0][k] = byte(s);
    maps[1][k] = byte(0.5 + curve);
    maps[2][k] = Math.round(255 * f);
    maps[3][k] = byte(wet);
    maps[4][k] = byte((y - 740) / 135 - s * 0.55);
    maps[5][k] = byte((s - 0.26) * 3 + (y - 450) / 380 - curve * 0.22);
    maps[6][k] = byte(
      (wet + 0.33) * clamp((0.65 - s) * 3) * clamp((570 - y) / 290),
    );
  }
  smoothGrid(maps[3], n, 3, maps[3]);
  return maps;
}
// Separable box filter with clamped boundary samples.
export function smoothGrid(
  input: Float32Array | Uint8Array,
  n: number,
  r: number,
): Float32Array;
export function smoothGrid(
  input: Uint8Array,
  n: number,
  r: number,
  out: Uint8Array,
): Uint8Array;
export function smoothGrid(
  input: Float32Array | Uint8Array,
  n: number,
  r: number,
  out: Float32Array | Uint8Array = new Float32Array(input.length),
) {
  const tmp = new Float32Array(input.length);
  for (let j = 0; j < n; j++) {
    let sum = 0;
    for (let i = -r; i < n; i++) {
      if (i === -r)
        for (let k = -r; k < r; k++)
          sum += input[j * n + clamp(i + k, 0, n - 1)];
      sum += input[j * n + clamp(i + r, 0, n - 1)];
      if (i >= 0) tmp[j * n + i] = sum / (2 * r + 1);
      sum -= input[j * n + clamp(i - r, 0, n - 1)];
    }
  }
  // Walk contiguous rows in both passes instead of transposing the
  // entire 2048-square image twice. Preserve the original sum order.
  const sums = new Float64Array(n);
  for (let k = -r; k < r; k++)
    for (let j = 0; j < n; j++) sums[j] += tmp[n * Math.max(k, 0) + j];
  for (let i = 0; i < n; i++) {
    const add = n * Math.min(i + r, n - 1),
      drop = n * Math.max(0, i - r);
    for (let j = 0; j < n; j++) {
      sums[j] += tmp[add + j];
      out[i * n + j] = Math.fround(sums[j] / (2 * r + 1));
      sums[j] -= tmp[drop + j];
    }
  }
  return out;
}

export function expand(folds: Uint8Array, drainage: Uint8Array, n: number) {
  const size = n * n;
  if (folds.length !== size * 2 || drainage.length !== size * 4)
    throw Error("Invalid compressed survey");
  const q = new Uint16Array(size);
  for (let i = 0; i < size; i++) {
    const d =
      folds[i] +
      256 * folds[i + size] +
      (i < n ? 0 : folds[i - n] + 256 * folds[i - n + size]);
    folds[i] = d;
    folds[i + size] = d >> 8;
    q[i] = d + (i % n ? q[i - 1] : 0);
  }
  const maps = new Uint8Array(size * 7);
  layers(q, n, drainage, maps);
  return maps;
}
