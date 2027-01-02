import { Water, dry } from "./water";
import { clamp, spawn } from "./height";
import { Space, support } from "./space";
import { M } from "../game/config/movement";
export type Ground = (x: number, z: number) => number;
export class Intent {
  a = 0;
  b = 0;
  lookX = 0;
  lookY = 0;
  jump = false;
  held = false;
  sprint = false;
}
export function axes(keys: Set<string>, out: Intent) {
  out.a =
    +(keys.has("KeyD") || keys.has("ArrowRight")) -
    +(keys.has("KeyA") || keys.has("ArrowLeft"));
  out.b =
    +(keys.has("KeyW") || keys.has("ArrowUp")) -
    +(keys.has("KeyS") || keys.has("ArrowDown"));
}
export const angle = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));
const dt = 1 / 60;
export class CharacterController {
  x = 0;
  z = spawn;
  y: number;
  vx = 0;
  vz = 0;
  vy = 0;
  speed = 0;
  heading = 0;
  facing = 0;
  wet = 0;
  dive = 0;
  immersion = 0;
  stamina = 1;
  private sample = dry();
  state:
    "swimming" | "wading" | "grounded" | "airborne" | "sliding" | "landing" =
    "grounded";
  get air() {
    return this.state === "airborne";
  }
  grace = 0;
  queued = 0;
  peak = 0;
  recovery = 0;
  landed = 0;
  jumped = false;
  constructor(
    public ground: Ground,
    public space = new Space(),
    public water?: Water,
  ) {
    this.y = ground(this.x, this.z);
  }
  private floor(x: number, z: number) {
    const h = this.ground(x, z);
    const hit = this.space.queryCapsule(
      x,
      this.y - 0.1,
      z,
      M.radius,
      M.height + 0.1,
    );
    if (!hit) return h;
    const top = support(hit,x,z)
    if (top > this.y + (this.air ? 0.001 : M.step) + 1e-6) return Infinity;
    return Math.max(h, top);
  }
  step(i: Intent, yaw = 0) {
    this.landed = 0;
    this.jumped = false;
    this.queued = i.jump ? M.buffer : this.queued - dt;
    const g = this.ground,
      x = this.x,
      z = this.z,
      h = g(x, z);
    const w = this.water?.sample(x, z, this.sample);
    const inWater = w?.isWater && this.y <= w.surfaceY + 0.05;
    const swimming = this.state === "swimming";
    const swim = !!(
      inWater &&
      w.type !== "fall" &&
      w.depth > (swimming ? 0.92 : 1.22)
    );
    this.wet = inWater ? 1 : Math.max(0, this.wet - dt / 6);
    this.stamina = clamp(this.stamina + dt * (swim ? -0.015 : 0.14));
    if (swimming && !swim) {
      this.y = h;
      this.vy = 0;
      this.state = "grounded";
      this.dive = 0;
    }
    if (swim) {
      this.state = "swimming";
      this.grace = this.queued = this.vy = 0;
    }
    this.immersion += clamp((swim ? 1.26 : 0) - this.immersion, -0.12, 0.12);
    let gx = g(x + 0.5, z) - g(x - 0.5, z),
      gz = g(x, z + 0.5) - g(x, z - 0.5);
    const slope = Math.sqrt(gx * gx + gz * gz);
    this.recovery = Math.max(0, this.recovery - dt);
    if (!this.air && !swim) {
      this.state =
        inWater && w.depth > 0.045
          ? "wading"
          : slope > Math.tan((M.slope * Math.PI) / 180)
            ? "sliding"
            : this.recovery
              ? "landing"
              : "grounded";
      this.grace = this.state === "sliding" ? 0 : M.coyote;
    }
    if (this.queued > 0 && this.grace > 0) {
      this.state = "airborne";
      this.jumped = true;
      this.grace = this.queued = 0;
      this.vy = M.jump;
      this.peak = this.y;
    }
    if (this.air) this.grace -= dt;
    const len = Math.sqrt(i.a * i.a + i.b * i.b),
      speed =
        (swim
          ? 3.55
          : (i.sprint ? M.sprint : M.run) *
            (this.state === "wading" ? 0.58 : 1)) / Math.max(1, len);
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    let dx = (i.a * c + i.b * s) * speed,
      dz = (i.b * c - i.a * s) * speed;
    if (inWater && (swim || this.state === "wading")) {
      const drift = w.flowSpeed * (swim ? 0.72 : Math.min(0.37, w.depth * 0.4));
      dx += w.flowDir.x * drift;
      dz += w.flowDir.z * drift;
    }
    // Only resist outward travel. Turning back always gives full control.
    if (x * dx > 0) dx *= clamp((4040 - Math.abs(x)) / 55);
    if (z * dz > 0) dz *= clamp((4040 - Math.abs(z)) / 55);
    if (len) this.heading = Math.atan2(dx, dz);
    this.facing +=
      angle(this.facing, this.heading) *
      (1 - Math.exp((-Math.LN10 * dt) / M.turnTime));
    // In a symmetric trough choose the free tangent, breaking ties toward +Z.
    if (!this.air && !swim && len) {
      if (Math.min(g(x + 0.45, z), g(x - 0.45, z)) > h + 0.5) {
        dz = Math.sign(dz || 1) * Math.max(1, Math.abs(dz));
        dx = 0;
      } else if (Math.min(g(x, z + 0.45), g(x, z - 0.45)) > h + 0.5) {
        dx = Math.sign(dx || 1) * Math.max(1, Math.abs(dx));
        dz = 0;
      }
    }
    const ax = dx - this.vx,
      az = dz - this.vz;
    const rate =
      (len ? M.acceleration : M.brake) *
      (this.air ? M.airControl : this.state === "landing" ? 0.78 : 1);
    const t = Math.min(1, (rate * dt) / (Math.sqrt(ax * ax + az * az) || 1));
    this.vx += ax * t;
    this.vz += az * t;
    if (this.state === "sliding") {
      gx /= slope;
      gz /= slope;
      const k = this.vx * gx + this.vz * gz + M.slide;
      this.vx -= k * gx;
      this.vz -= k * gz;
    }
    this.speed = Math.sqrt(this.vx ** 2 + this.vz ** 2);
    if (swim) {
      const a = x + dt * this.vx,
        b = z + dt * this.vz;
      if (
        !this.space.queryCapsule(a, this.y - 1, b, M.radius, M.height) &&
        g(a, b) <= this.y + M.step
      ) {
        this.x = a;
        this.z = b;
      }
      const next = this.water!.sample(this.x, this.z, this.sample);
      const target =
        i.sprint && !i.held ? Math.min(3, Math.max(0, next.depth - 1.4)) : 0;
      this.dive += clamp(
        target - this.dive,
        -dt * (i.held ? 4 : 1.6),
        dt * 1.5,
      );
      this.dive = Math.min(this.dive, Math.max(0, next.depth - 1.12));
      this.y = next.isWater ? next.surfaceY - this.dive : g(this.x, this.z);
      return;
    }
    const n = Math.max(1, Math.ceil((this.speed * dt) / M.substep));
    let floor = this.y;
    for (let j = 0; j < n; j++) {
      const a = clamp(this.x + (this.vx * dt) / n, -4040, 4040),
        b = clamp(this.z + (this.vz * dt) / n, -4040, 4040);
      if (this.floor(a, this.z) <= this.y + M.step + 1e-6) this.x = a;
      if (this.floor(this.x, b) <= this.y + M.step + 1e-6) this.z = b;
      floor = this.floor(this.x, this.z);
      if (!Number.isFinite(floor)) floor = this.ground(this.x, this.z);
      if (!this.air && floor < this.y - M.step) {
        this.state = "airborne";
        this.grace -= dt;
        this.peak = this.y;
        this.vy = 0;
      }
      if (!this.air) this.y = floor;
    }
    if (this.air) {
      if (!i.held) this.vy = Math.min(this.vy, M.release);
      this.vy -= M.gravity * dt;
      this.y += this.vy * dt;
      this.peak = Math.max(this.y, this.peak);
      if (this.y <= floor && this.vy <= 0) {
        this.landed = this.peak - floor;
        this.recovery = clamp(this.landed * M.recovery, 0.035, 0.24);
        this.y = floor;
        this.vy = 0;
        this.state = "landing";
      }
    }
  }
}
