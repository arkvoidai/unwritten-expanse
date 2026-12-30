export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export function random(seed = 932) {
  return () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
}
const rng = random(),
  table = Float32Array.from({ length: 65536 }, () => rng() * 2 - 1);
const hash = (x: number, z: number) => table[(x & 255) + ((z & 255) << 8)];
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    t = smooth(x - i);
  return mix(
    mix(hash(i, j), hash(i + 1, j), t),
    mix(hash(i, j + 1), hash(i + 1, j + 1), t),
    smooth(z - j),
  );
}
export const spawn = -246;
export function height(x: number, z: number) {
  const u = x + 31 * noise(x / 95, z / 112),
    v = z + 29 * noise(z / 135, x / 140);
  let ridge = 0,
    w = 1;
  for (let f = 1 / 147; f < 0.4; f *= 2.09) {
    const r = (1 - Math.abs(noise(u * f + 71, v * f))) ** 2;
    ridge += w * r;
    w *= 0.45 * (0.55 + 0.45 * r);
  }
  const side = Math.abs(u + 57 * Math.sin(v / 85));
  const banks = smooth(clamp((side - 28) / 270));
  const hills =
    105 *
      Math.exp(-(((v - 230 + 0.46 * u) / 104) ** 2)) *
      (0.58 + 0.45 * ridge) *
      (1 - banks) +
    25 +
    22 * noise(u / 98, v / 102) +
    ridge * 17;
  const wall =
    banks * (95 + 68 * ridge + 66 * smooth(clamp((ridge - 0.94) * 1.56)));
  const path = z - spawn;
  const ledge =
    104 * Math.exp(-((x / 64) ** 2 + (Math.max(0, path) / 49) ** 2));
  const plateau = 1 - smooth(clamp((Math.hypot(x, path) - 4) / 37));
  return mix(
    hills + wall + ledge,
    150 -
      0.16 * path -
      0.012 * Math.max(0, path) ** 2 +
      0.045 * x +
      noise(x / 7, z / 7) * 0.37,
    plateau,
  );
}
export class Heightfield {
  constructor(
    public data = Float32Array.from({ length: 513 ** 2 }, (_, i) =>
      height((i % 513) * 2 - 512, Math.floor(i / 513) * 2 - 512),
    ),
  ) {}
  at(x: number, z: number) {
    const a = clamp(x * 0.5 + 256, 0, 512),
      b = clamp(z * 0.5 + 256, 0, 512),
      i = Math.min(511, Math.floor(a)),
      j = Math.min(511, Math.floor(b)),
      k = i + j * 513,
      d = this.data;
    return mix(
      mix(d[k], d[k + 1], a - i),
      mix(d[k + 513], d[k + 514], a - i),
      b - j,
    );
  }
  normal(x: number, z: number) {
    const a = this.at(x - 2, z) - this.at(x + 2, z),
      b = this.at(x, z - 2) - this.at(x, z + 2),
      len = Math.hypot(a, 4, b);
    return [a / len, 4 / len, b / len];
  }
}
