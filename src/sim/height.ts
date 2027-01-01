import {
  type Cell,
  exclusion,
  cellId,
  sample,
  region,
  regions,
} from "./reach.ts";
import type { Water } from "./water";
import { height, clamp } from "./relief.ts";
export * from "./relief.ts";
export type Survey = {
  data: Float32Array;
  maps: Uint8Array;
  surface: Uint8Array;
  climate: Uint8Array;
};
export function decode(delta: Uint8Array, maps: Uint8Array, n: number): Survey {
  const size = n * n;
  if (delta.length !== size * 2 || maps.length !== size * 7)
    throw Error("Invalid survey dimensions");
  const data = new Float32Array(size),
    surface = new Uint8Array(size * 4),
    climate = new Uint8Array(size * 4);
  let q = 0;
  for (let i = 0; i < size; i++) {
    q = ((i % n ? q : 0) + delta[i] + (delta[size + i] << 8)) & 65535;
    data[i] = q / 64;
  }
  for (let i = 0; i < size; i++) {
    const x = data[i % n ? i - 1 : i] - data[(i + 1) % n ? i + 1 : i],
      z = data[i >= n ? i - n : i] - data[i < size - n ? i + n : i],
      l = 127 / Math.sqrt(x * x + 16 + z * z);
    surface[4 * i] = 128 + x * l;
    surface[4 * i + 1] = 128 + z * l;
    surface[4 * i + 2] = maps[5 * size + i];
    surface[4 * i + 3] = maps[size + i];
    climate[4 * i] = maps[3 * size + i];
    climate[4 * i + 1] = maps[2 * size + i];
    climate[4 * i + 2] = maps[4 * size + i];
    climate[4 * i + 3] = maps[i];
  }
  return { data, maps, surface, climate };
}
export class Heightfield {
  cells?: Cell[];
  excluded(x: number, z: number) {
    if (Math.abs(x) < 6.7 && z < -250 && z > -278) return true;
    return this.cells && exclusion(this.cells[cellId(x, z)], x, z);
  }
  water?: Water;
  outer?: Uint16Array;
  readonly n: number;
  data: Float32Array;
  maps: Uint8Array;
  constructor(
    data: Float32Array = Float32Array.from(
      { length: 513 ** 2 },
      (_, i) => height((i % 513) * 2 - 512, Math.floor(i / 513) * 2 - 512),
    ),
    maps: Uint8Array = new Uint8Array(),
  ) {
    this.data = data;
    this.maps = maps;
    this.n = Math.sqrt(data.length);
  }
  private sample(
    d: Float32Array | Uint8Array,
    x: number,
    z: number,
    layer: number,
  ) {
    const n = this.n,
      c = Math.floor(n / 2),
      a = clamp(x * 0.5 + c, 0, n - 1),
      b = clamp(z * 0.5 + c, 0, n - 1),
      i = Math.min(n - 2, Math.floor(a)),
      j = Math.min(n - 2, Math.floor(b)),
      k = i + j * n + layer * n * n,
      u = a - i,
      v = b - j;
    return (
      (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) +
      (d[k + n] * (1 - u) + d[k + n + 1] * u) * v
    );
  }
  at(x: number, z: number) {
    if (this.outer) {
      const d = Math.max(Math.abs(x), Math.abs(z));
      if (d >= 2048) return sample(this.outer, x, z);
      if (d > 1590) {
        const t = (d - 1590) / 458;
        return (
          this.sample(this.data, x, z, 0) * (1 - t * t * (3 - 2 * t)) +
          sample(this.outer, x, z) * t * t * (3 - 2 * t)
        );
      }
    }
    return this.sample(this.data, x, z, 0);
  }
  mask(layer: number, x: number, z: number) {
    if (this.outer && Math.max(Math.abs(x), Math.abs(z)) > 1590) {
      const r = regions[region(x, z)];
      if (layer === 3 || layer === 6) return r[3];
      if (layer === 2) return 0;
      const ny = this.normal(x, z)[1];
      return layer === 0 ? (Math.acos(ny) * 2) / Math.PI : 1 - ny;
    }
    return this.maps.length ? this.sample(this.maps, x, z, layer) / 255 : 0;
  }
  slope(x: number, z: number) {
    return this.maps.length
      ? (this.mask(0, x, z) * Math.PI) / 2
      : Math.acos(this.normal(x, z)[1]);
  }
  moisture(x: number, z: number) {
    return this.mask(3, x, z);
  }
  flow(x: number, z: number) {
    return this.mask(2, x, z);
  }
  forest(x: number, z: number) {
    return this.mask(6, x, z);
  }
  normal(x: number, z: number) {
    const a = this.at(x - 2, z) - this.at(x + 2, z),
      b = this.at(x, z - 2) - this.at(x, z + 2),
      len = Math.hypot(a, 4, b);
    return [a / len, 4 / len, b / len];
  }
}
