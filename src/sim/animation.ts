import { clamp } from "./relief";
const aliases: Record<string, string[]> = {
  hips: ["hips", "pelvis", "hip"],
  spine: ["spine", "spine01"],
  chest: ["chest", "spine1", "spine02"],
  head: ["head"],
  neck: ["neck"],
  thigh: ["upleg", "upperleg", "thigh", "legupper"],
  shin: ["leg", "shin", "calf", "lowerleg", "leglower"],
  foot: ["foot", "ankle"],
  arm: ["arm", "upperarm", "armupper"],
  forearm: ["forearm", "lowerarm", "armlower"],
  hand: ["hand", "wrist"],
  eye: ["eye"],
};
export function boneName(raw: string) {
  const n = raw
    .toLowerCase()
    .replace(/^.*[:|]|mixamorig|bip0?1|def[-_]|[^a-z0-9]/g, "");
  for (const [bone, parts] of Object.entries(aliases))
    for (const part of parts) {
      if (n === part) return bone;
      for (const side of ["left", "right"])
        for (const tag of [side, side[0]])
          if (n === tag + part || n === part + tag)
            return bone + side[0].toUpperCase();
    }
  return raw;
}
export const states = [
  "idle",
  "walk",
  "run",
  "sprint",
  "jump",
  "fall",
  "land",
  "turn",
  "stop",
  "swim",
  "climb",
  "combat",
  "cast",
  "emote",
  "hit",
  "die",
] as const;
export type State = (typeof states)[number];
export function clipName(name: string): State | undefined {
  const s = name.toLowerCase().replace(/[^a-z]/g, "");
  if (/landing|land|jumpend/.test(s)) return "land";
  if (/airborne|fall|jumploop/.test(s)) return "fall";
  if (/dash|sprint/.test(s)) return "sprint";
  if (/brake|stop/.test(s)) return "stop";
  if (/jog/.test(s)) return "run";
  if (/rest|stand/.test(s)) return "idle";
  return states.find((k) => s.includes(k));
}
export type Q = [number, number, number, number];
function mul([a, b, c, d]: Q, [x, y, z, w]: Q): Q {
  return [
    d * x + a * w + b * z - c * y,
    d * y + b * w + c * x - a * z,
    d * z + c * w + a * y - b * x,
    d * w - a * x - b * y - c * z,
  ];
}
export function retarget(source: Q, target: Q, pose: Q) {
  const [x, y, z, w] = source;
  return mul(target, mul([-x, -y, -z, w], pose));
}
export function solve(down: number, forward: number, a = 0.4, b = 0.4) {
  const d = clamp(
    Math.hypot(down, forward),
    Math.abs(a - b) + 0.0001,
    a + b - 0.0001,
  );
  const upper = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const knee = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
  return { hip: -Math.atan2(forward, down) - upper, knee };
}
export type Options = {
  fade?: number;
  layer?: "base" | "upper" | "additive";
  mask?: string[];
  duration?: number;
};
type Action = {
  state: State;
  mask?: string[];
  fade: number;
  time: number;
  duration: number;
  weight: number;
};
export class Animator {
  state: State = "idle";
  history: string[] = ["idle"];
  weights: Record<string, number> = Object.fromEntries(
    states.map((s) => [s, +(s === "idle")]),
  );
  params: Record<string, number> = {};
  actions = new Map<string, Action>();
  private events = new Map<string, Set<() => void>>();
  private previous = 0;
  private timer = 0;
  phase = 0;
  clock = 0;
  play(state: State, o: Options = {}) {
    this.actions.set(o.layer ?? "base", {
      state,
      mask: o.mask,
      fade: o.fade ?? 0.18,
      duration: o.duration ?? 1,
      time: 0,
      weight: 0,
    });
  }
  setParam(k: string, v: number) {
    this.params[k] = v;
  }
  onEvent(name: string, cb: () => void) {
    const list = this.events.get(name) ?? new Set();
    this.events.set(name, list);
    list.add(cb);
    return () => list.delete(cb);
  }
  emit(name: string) {
    this.events.get(name)?.forEach((cb) => cb());
  }
  update(
    dt: number,
    speed: number,
    air: boolean,
    vy: number,
    swim: boolean,
    impact: number,
    turn: number,
  ) {
    this.clock += dt;
    this.timer -= dt;
    for (const [k, a] of this.actions) {
      a.time += dt;
      a.weight = clamp(
        Math.min(a.time, a.duration - a.time) / Math.max(0.001, a.fade),
      );
      if (a.time >= a.duration) this.actions.delete(k);
    }
    const base = this.actions.get("base");
    if (air || swim) this.timer = 0;
    else if (impact > 0 || this.state === "fall" || this.state === "jump")
      this.timer = clamp(0.11 + impact * 0.035, 0.12, 0.38);
    else if (this.previous > 0.15 && speed <= 0.15 && this.timer <= 0)
      this.timer = 0.19;
    const move = speed > 0.15;
    const state =
      base?.state ??
      (swim
        ? "swim"
        : air
          ? vy > 0
            ? "jump"
            : "fall"
          : this.timer > 0
            ? impact > 0 || ["jump", "fall", "land"].includes(this.state)
              ? "land"
              : "stop"
            : !move
              ? Math.abs(turn) > 0.08
                ? "turn"
                : "idle"
              : speed > 7
                ? "sprint"
                : speed > 3.3
                  ? "run"
                  : "walk");
    this.previous = speed;
    if (this.state !== state) {
      this.history.push(state);
      if (this.history.length > 10) this.history.shift();
      this.state = state;
      this.clock = 0;
      this.emit(state);
    }
    const run = clamp((speed - 2) / 4),
      fast = clamp((speed - 6) / 2.5);
    const moving = !base && ["walk", "run", "sprint"].includes(state);
    const target = moving
      ? { walk: 1 - run, run: run - fast, sprint: fast }
      : null;
    const alpha = 1 - Math.exp((-3 * dt) / Math.max(0.001, base?.fade ?? 0.18));
    for (const s of states)
      this.weights[s] +=
        ((target ? (target[s as keyof typeof target] ?? 0) : +(s === state)) -
          this.weights[s]) *
        alpha;
    const last = this.phase;
    this.phase += (dt * speed) / (1.28 + 1.06 * run + 0.53 * fast);
    if (moving && Math.floor(this.phase * 2) !== Math.floor(last * 2))
      this.emit("footstep");
  }
}
// Constrained Verlet tip in local space, against a body sphere.
export class Strand {
  x = 0;
  y = -0.2;
  px = 0;
  py = -0.2;
  step(dt: number, force: number, center: number) {
    const x = this.x,
      y = this.y,
      t = Math.min(0.034, dt);
    this.x += 0.82 * (x - this.px) + force * t * t;
    this.y += 0.82 * (y - this.py) - 9 * t * t;
    this.px = x;
    this.py = y;
    const d = Math.max(0.001, Math.hypot(this.x - center, this.y + 0.15));
    if (d < 0.105) {
      this.x = center + ((this.x - center) * 0.105) / d;
      this.y = -0.15 + ((this.y + 0.15) * 0.105) / d;
    }
    const k = 0.2 / Math.max(0.001, Math.hypot(this.x, this.y));
    this.x *= k;
    this.y *= k;
    return Math.atan2(this.x, -this.y);
  }
}
