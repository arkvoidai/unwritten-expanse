import { random, clamp } from "../../sim/relief.ts";
import { region, type Stamp, type Feature } from "../../sim/reach.ts";
import layouts from "../../../world/ruins/layouts.json" with { type: "json" };
export const modules = [
  "paving",
  "gate",
  "wall",
  "battered",
  "pillar",
  "stele",
  "slabs",
  "rubble",
  "stair",
  "plinth",
  "arch",
  "aqueduct",
  "pier",
  "span",
  "fallen",
  "tower",
  "cistern",
  "boundary",
  "statue",
  "lintel",
  "sapling",
] as const;
type Module = (typeof modules)[number];
type Layout = {
  damage?: number;
  age?: number;
  id: string;
  tags: string[];
  modules: [Module, number, number, number, number][];
};
export function validate(o: unknown): Layout {
  const l = o as Layout;
  if (
    !l ||
    [l.damage, l.age].some(
      (v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 1),
    ) ||
    typeof l.id !== "string" ||
    !l.id ||
    !Array.isArray(l.tags) ||
    !l.tags.every((t) =>
      ["entrance", "hidden room", "loot nook", "vantage"].includes(t),
    ) ||
    !Array.isArray(l.modules) ||
    !l.modules.length ||
    !l.modules.every(
      (m) =>
        Array.isArray(m) &&
        m.length === 5 &&
        modules.includes(m[0]) &&
        m
          .slice(1)
          .every(
            (n) =>
              typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 8,
          ) &&
        Number.isInteger(m[4]) &&
        m[4] >= 0 &&
        m[4] < 4,
    )
  )
    throw Error("Invalid ruin layout");
  return l;
}
export const plans = layouts.map(validate);
export type Site = Stamp & {
  plan: number;
  seed: number;
  y: number;
  age: number;
  damage: number;
  wet: number;
  slope: number;
};
export function scatter(
  seed: number,
  ground: (x: number, z: number) => number,
  moisture: (x: number, z: number) => number,
  blocked: Feature[],
) {
  const rng = random(seed),
    sites: Site[] = [];
  // Keep the approach paths and 32 m graded margins inside a streaming cell.
  for (let i = 0; i < 30; i++) {
    let score = -Infinity,
      best: Site | undefined;
    for (let n = 0; n < 14000; n++) {
      const x =
        i === 0
          ? (rng() < 0.5 ? -1 : 1) * (40 + Math.floor(rng() * 22) * 8)
          : Math.floor(rng() * 905 - 452) * 8;
      const z =
        i === 0
          ? -352 + Math.floor(rng() * 34) * 8
          : Math.floor(rng() * 905 - 452) * 8;
      const d = Math.max(Math.abs(x), Math.abs(z)),
        margin = Math.max(
          Math.abs(x - 256 * Math.round(x / 256)),
          Math.abs(z - 256 * Math.round(z / 256)),
        );
      if (
        Math.min(
          Math.abs(x - 256 * Math.round(x / 256)),
          Math.abs(z - 256 * Math.round(z / 256)),
        ) < 40 ||
        (d > 1500 && d < 2100) ||
        (i > 0 && d < 300) ||
        (i > 0 && i < 5 && d > 1500) ||
        (i >= 5 && (d < 2100 || (n < 11500 && region(x, z) !== 1 + (i % 6))))
      )
        continue;
      if (
        sites.some((s) => Math.hypot(x - s.x, z - s.z) < 350) ||
        blocked.some(
          (b) =>
            Math.hypot(x - b.x, z - b.z) <
            (Reflect.get(b, "radius") ?? 20) + 32,
        )
      )
        continue;
      const y = ground(x, z);
      let slope = 0;
      for (let a = -16; a <= 16; a += 8)
        for (let b = -16; b <= 16; b += 8)
          slope = Math.max(slope, Math.abs(ground(x + a, z + b) - y) / 16);
      if (slope > (i >= 5 ? 0.6 : 0.4)) continue;
      const wet = moisture(x, z),
        quality =
          (region(x, z) === 1 + (i % 6) ? 0.4 : 0) -
          slope +
          0.11 * wet +
          0.04 * rng() -
          0.00005 * margin;
      if (quality > score) {
        score = quality;
        best = {
          x,
          z,
          y,
          wet,
          slope,
          kind: "building",
          id: "redacted-" + (i + 1),
          halfX: 11,
          halfZ: 11,
          plan: i % plans.length,
          age: 0.4 + 0.6 * rng(),
          damage: 0.18 + 0.66 * rng(),
          seed: Math.floor(rng() * 1e8),
        };
      }
    }
    if (!best) throw Error("No bench for site " + i);
    const plan = plans[best.plan];
    best.age = plan.age ?? best.age;
    best.damage = plan.damage ?? best.damage;
    sites.push(best);
  }
  return sites;
}
export function grade(
  s: Site,
  data: Uint16Array,
  n: number,
  step: number,
  scale: number,
) {
  for (let a = -32; a <= 32; a += step)
    for (let b = -32; b <= 32; b += step) {
      const i = (n >> 1) + (s.x + a) / step + n * ((n >> 1) + (s.z + b) / step);
      const t = clamp((32 - Math.max(Math.abs(a), Math.abs(b))) / 16);
      data[i] = Math.round(
        data[i] + (s.y * scale - data[i]) * t * t * (3 - 2 * t),
      );
    }
}
