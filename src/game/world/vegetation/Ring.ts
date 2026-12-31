import { Heightfield, noise, spawn } from "../../../sim/height";
import { Batch } from "./Batch";
function hash(x: number, z: number) {
  let n = Math.imul(x, 3266489917) ^ Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
export class Ring {
  row = 0;
  x = Infinity;
  z = Infinity;
  reduced = false;
  step: number;
  radius: number;
  constructor(
    readonly h: Heightfield,
    readonly batches: Batch[],
    spacing: number,
  ) {
    this.step = spacing;
    this.radius = Math.ceil(29 / this.step);
  }
  start(x: number, z: number) {
    this.row = -this.radius;
    this.x = Math.round(x / this.step);
    this.z = Math.round(z / this.step);
    for (let i = 0; i < 3; i++) this.batches[i].count = 0;
  }
  next() {
    const { step, h, radius } = this,
      j = this.z + this.row++;
    for (let i = this.x - radius; i <= this.x + radius; i++) {
      const t = hash(i, j),
        x = (i + t) * step,
        z = (j + hash(j + 33, i)) * step;
      const d = Math.sqrt((x - this.x * step) ** 2 + (z - this.z * step) ** 2);
      if (
        (this.reduced && d > 9 && t > 0.65) ||
        d > 28 ||
        (Math.abs(x + 6) < 4.3 && Math.abs(z + 241) < 2.9) ||
        h.excluded(x, z) ||
        (h.water && h.water.bankDistance(x, z) < 2) ||
        (Math.abs(z - spawn) < 75 &&
          Math.abs(x - 2 * Math.sin(z / 6)) < 1 + t * 0.98) ||
        h.slope(x, z) > 0.61
      )
        continue;
      const y = h.at(x, z);
      if (
        y > 562 ||
        noise(x / 9, z / 8) + t * 0.74 < -0.22 ||
        h.flow(x, z) > 0.4
      )
        continue;
      const scale =
        (0.42 + 0.86 * hash(i + 71, j)) * (0.68 + h.moisture(x, z) * 0.7);
      const tone = 0.74 + 0.42 * t;
      if (d < 11) this.batches[0].push(x, y, z, scale, 6 * t, 0, tone, -1, 8);
      if (d > 3 && d < 19)
        this.batches[1].push(x, y, z, scale, 6 * t, 0, tone, 8, 16);
      if (d > 10) this.batches[2].push(x, y, z, scale, 6 * t, 0, tone, 16, 25);
    }
    return this.row > radius;
  }
}
