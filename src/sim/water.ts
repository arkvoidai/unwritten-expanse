export interface Station {
  x: number;
  z: number;
  y: number;
  r: number;
  speed: number;
  depth: number;
  type: "river" | "lake" | "pool" | "fall";
}
export function dry() {
  return {
    isWater: false,
    surfaceY: -Infinity,
    depth: 0,
    flowDir: { x: 0, z: 0 },
    flowSpeed: 0,
    type: "dry" as Station["type"] | "dry",
  };
}
export class Water {
  runoff = 0;
  get rise(){return this.runoff*.22}
  readonly path: Station[];
  readonly ground: (x: number, z: number) => number;
  constructor(path: Station[], ground: (x: number, z: number) => number) {
    this.path = path;
    this.ground = ground;
  }
  bankDistance(x: number, z: number) {
    const j = (z - this.path[0].z) * 0.5,
      i = Math.floor(j);
    if (i < 0 || i >= this.path.length - 1) return Infinity;
    const a = this.path[i],
      b = this.path[i + 1],
      f = j - i;
    return Math.abs(x - a.x - f * (b.x - a.x)) - a.r - f * (b.r - a.r);
  }
  sample(x: number, z: number, out = dry()) {
    out.isWater = false;
    out.surfaceY = -Infinity;
    out.depth = out.flowSpeed = out.flowDir.x = out.flowDir.z = 0;
    out.type = "dry";
    if (this.bankDistance(x, z) > 2) return out;
    const j = (z - this.path[0].z) * 0.5,
      i = Math.floor(j),
      a = this.path[i],
      b = this.path[i + 1],
      f = j - i;
    const surface = this.rise + a.y + f * (b.y - a.y),
      depth = surface - this.ground(x, z);
    if (depth <= 0) return out;
    out.isWater = true;
    out.surfaceY = surface;
    out.depth = depth;
    out.type = f < 0.5 ? a.type : b.type;
    out.flowSpeed = (a.speed + f * (b.speed - a.speed))*(1+.4*this.runoff);
    if (out.flowSpeed > 0) {
      const dx = a.x - b.x,
        dz = a.z - b.z,
        n = Math.hypot(dx, dz);
      out.flowDir.x = dx / n;
      out.flowDir.z = dz / n;
    }
    return out;
  }
  isWater(x: number, z: number) {
    return this.sample(x, z).isWater;
  }
  waterHeightAt(x: number, z: number) {
    return this.sample(x, z).surfaceY;
  }
  depthAt(x: number, z: number) {
    return this.sample(x, z).depth;
  }
  flowAt(x: number, z: number) {
    const s = this.sample(x, z);
    return { x: s.flowDir.x * s.flowSpeed, z: s.flowDir.z * s.flowSpeed };
  }
}
