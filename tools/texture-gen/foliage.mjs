import { PNG } from "pngjs";
const clamp = (x) => Math.min(1, Math.max(0, x));
// Distance to a tapering frond, branching stem or leaf margin in tile units.
export function frond(i, x, y) {
  const t = y + 0.5;
  x -= 0.048 * Math.sin(t * 5 + i);
  const blade = (u, v, w, l) =>
    Math.min(
      l - Math.abs(v),
      w * Math.sqrt(Math.max(0, 1 - (v / l) ** 2)) - Math.abs(u),
    );
  let d = 0.009 - Math.abs(x);
  if (i === 0) d = blade(x, y, 0.25, 0.44) - 0.006 * Math.cos(y * 103);
  else if (i === 4) d = blade(x, y, 0.048 * (1.2 - t), 0.47);
  else if (i === 5)
    d = 0.36 - Math.hypot(x, y) + 0.032 * Math.sin(97 * x) * Math.sin(81 * y);
  else {
    const n = [0, 29, 18, 7][i];
    for (let k = 1; k < n; k++) {
      const sign = k % 2 ? -1 : 1,
        a = k / n - 0.5,
        u = x * sign,
        v = y - a,
        len = (0.14 + 0.056 * Math.cos(13 * a)) * (1 - 0.6 * a);
      d = Math.max(
        d,
        blade(
          0.6 * u - 0.8 * v,
          0.8 * u + 0.6 * v - len,
          i === 1 ? 0.009 : i === 2 ? 0.027 : 0.081,
          len,
        ),
      );
    }
  }
  return Math.min(0.479 - Math.abs(y), d);
}
export function mip(alpha, n, threshold = 128) {
  const out = new Uint8ClampedArray((n * n) / 4);
  const coverage = alpha.reduce((a, x) => a + Number(x >= threshold), 0) / 4;
  for (let y = 0; y < n; y += 2)
    for (let x = 0; x < n; x += 2) {
      const j = y * n + x;
      out[j / 4 + x / 4] =
        (alpha[j] + alpha[j + 1] + alpha[j + n] + alpha[j + n + 1]) / 4;
    }
  let lo = 0,
    hi = 5;
  for (let j = 0; j < 13; j++) {
    const k = (lo + hi) / 2;
    if (out.reduce((a, x) => a + Number(x * k >= threshold), 0) < coverage)
      lo = k;
    else hi = k;
  }
  return out.map((x) => x * hi);
}
export function foliage() {
  // Horizontal mip strip for each of the six silhouettes.
  const png = new PNG({ width: 512, height: 1536 });
  for (let i = 0; i < 6; i++) {
    let a = Uint8ClampedArray.from(
      { length: 65536 },
      (_, k) =>
        255 *
        clamp(0.5 + frond(i, (k % 256) / 255 - 0.5, (k >> 8) / 255 - 0.5) * 42),
    );
    for (let n = 256; n >= 8; n /= 2) {
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const k = 4 * (512 - 2 * n + x + 512 * (256 * i + y)),
            u = x / n - 0.5,
            v = y / n - 0.5;
          const vein =
            Math.abs(u + 0.048 * Math.sin((v + 0.5) * 5 + i)) < 0.007 ||
            Math.abs(Math.sin((v - 0.62 * Math.abs(u)) * 50)) < 0.13;
          const c = (vein ? 1.24 : 1) + 0.19 * v + 0.06 * Math.cos(u * 37 + i);
          png.data.set([76 * c, 97 * c, 51 * c, a[x + y * n]], k);
        }
      a = mip(a, n);
    }
  }
  return PNG.sync.write(png);
}
