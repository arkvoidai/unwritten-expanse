import { clamp, spawn } from "./height";
export type Ground = (x: number, z: number) => number;
export class Trunks {
  cells = new Map<number, number[][]>();
  add(x: number, z: number, r: number) {
    for (let i = Math.floor(x / 4) - 1; i <= Math.floor(x / 4) + 1; i++)
      for (let j = Math.floor(z / 4) - 1; j <= Math.floor(z / 4) + 1; j++) {
        const k = i * 1000 + j,
          a = this.cells.get(k) ?? [];
        a.push([x, z, r + 0.24]);
        this.cells.set(k, a);
      }
  }
  hits(x: number, z: number) {
    return this.cells
      .get(Math.floor(x / 4) * 1000 + Math.floor(z / 4))
      ?.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r);
  }
}
export function axes(keys: Set<string>) {
  const down = (a: string, b: string) => +(keys.has(a) || keys.has(b));
  return [
    down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft"),
    down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown"),
  ];
}
export class CharacterController {
  x = 0;
  z = spawn;
  y: number;
  vy = 0;
  air = false;
  speed = 0;
  heading = 0;
  constructor(
    public ground: Ground,
    public trunks = new Trunks(),
  ) {
    this.y = ground(this.x, this.z);
  }
  step(a: number, b: number, yaw: number, sprint: boolean, jump: boolean) {
    const dt = 1 / 60,
      len = Math.hypot(a, b),
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    this.speed = len < 0.1 ? 0 : sprint ? 8.5 : len < 0.55 ? 2 : 6;
    let dx = ((a * c + b * s) * this.speed) / (len || 1),
      dz = ((b * c - a * s) * this.speed) / (len || 1);
    if (this.speed) this.heading = Math.atan2(dx, dz);
    const { x, z, ground: g } = this;
    const gx = g(x + 0.5, z) - g(x - 0.5, z),
      gz = g(x, z + 0.5) - g(x, z - 0.5),
      slope = Math.hypot(gx, gz);
    if (!this.air) {
      if (slope > Math.tan((50 * Math.PI) / 180)) {
        const k = (Math.max(0, dx * gx + dz * gz) / slope + 3) / slope;
        dx -= gx * k;
        dz -= gz * k;
      } else if (jump) {
        this.vy = 6;
        this.air = true;
      }
    }
    const nx = clamp(x + dx * dt, -509, 509),
      nz = clamp(z + dz * dt, -509, 509);
    if (!this.trunks.hits(nx, z)) this.x = nx;
    if (!this.trunks.hits(this.x, nz)) this.z = nz;
    const h = g(this.x, this.z);
    if (this.air) {
      this.vy -= 17 * dt;
      this.y += this.vy * dt;
      if (this.y <= h) {
        this.vy = 0;
        this.air = false;
      }
    }
    if (!this.air) this.y = h;
  }
}
export function safeCamera(
  g: Ground,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
) {
  for (let i = 1; i <= 18; i++) {
    const t = i / 18;
    dy = Math.max(dy, (g(x + t * dx, z + t * dz) + 0.28 - y) / t);
  }
  return [x + dx, y + dy, z + dz];
}
