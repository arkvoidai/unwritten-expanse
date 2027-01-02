import { clamp, random } from "../../sim/relief";
export const types = [
  "clear",
  "hazy",
  "overcast",
  "drizzle",
  "rain",
  "storm",
  "fog",
  "snow",
] as const;
export type Kind = (typeof types)[number];
export type Place = { x: number; y: number; z: number };
export const labels = [
  "Clear",
  "Hazy",
  "Overcast",
  "Drizzle",
  "Heavy rain",
  "Thunderstorm",
  "Fog",
  "Snow at altitude",
];
// Cloud, precipitation, wind, gust, humidity, mist, sea-level cooling, lightning.
const fronts: Record<Kind, number[]> = {
  clear: [0, 0, 1.2, 0.12, 0.55, 1, 0, 0],
  hazy: [0.24, 0, 1.6, 0.16, 0.71, 1.35, 0, 0],
  overcast: [0.84, 0, 3, 0.24, 0.8, 1.28, 1, 0],
  drizzle: [0.85, 0.26, 2.2, 0.2, 0.91, 1.6, 1, 0],
  rain: [0.95, 0.84, 5, 0.36, 0.98, 1.9, 2, 0],
  storm: [1, 1, 9, 0.55, 1, 2.2, 2, 0.055],
  fog: [0.54, 0, 0.58, 0.08, 0.99, 3.6, 1, 0],
  snow: [0.82, 0.65, 3, 0.27, 0.95, 1.65, 7.5, 0],
};
const next: Record<Kind, Kind[]> = {
  clear: ["clear", "hazy", "hazy", "fog"],
  hazy: ["clear", "overcast", "overcast", "fog"],
  overcast: ["hazy", "drizzle", "drizzle", "snow"],
  drizzle: ["overcast", "rain", "rain", "fog"],
  rain: ["drizzle", "overcast", "storm"],
  storm: ["rain", "rain", "drizzle"],
  fog: ["hazy", "clear", "drizzle"],
  snow: ["overcast", "drizzle"],
};
export const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (h: number) => ((h % 24) + 24) % 24;
export const temperature = (base: number, y: number) => base - 0.0065 * y;
export const thunderDelay = (metres: number) => metres / 343;
export const flash = (age: number, reduced: boolean) =>
  age < 0 || age >= 0.32
    ? 0
    : (reduced ? 0.045 : 0.28) *
      Math.sin((Math.PI * age) / 0.32) ** 2 *
      (reduced ? 1 : 0.92 + 0.08 * Math.cos(age * 42));
export const canStrike = (elapsed: number) => elapsed >= 18;
export const windGain = (speed: number) => Math.min(2.65, 0.36 + 0.48 * speed);
export const sheltered = (
  x: number,
  y: number,
  z: number,
  canopy: number,
  indoor = false,
) =>
  indoor
    ? 1
    : Math.max(
        ease((canopy - 0.54) / 0.38),
        ease(
          Math.min(7.2 - Math.abs(x), 7.1 - Math.abs(z + 271), 157.7 - y) / 0.6,
        ),
      );
export function reservoir(
  value: number,
  target: number,
  seconds: number,
  fill: number,
  dry: number,
) {
  return mix(
    value,
    target,
    1 - Math.exp(-seconds / (target > value ? fill : dry)),
  );
}
export function cell(x: number, z: number, time: number) {
  return (
    0.5 +
    0.26 * Math.sin(x * 0.0019 + z * 0.0011 - time * 0.0009) +
    0.22 * Math.sin(z * 0.0026 - x * 0.0012 - time * 0.0006)
  );
}
export type WeatherState = ReturnType<typeof evaluate>;
function evaluate(
  kind: Kind,
  f: number[],
  point: Place,
  h: number,
  season: number,
  phase: number,
  wet: number,
  puddle: number,
  runoff: number,
  snow: number,
) {
  const [
    cloud,
    rain,
    wind,
    gustiness,
    humidity,
    mist,
    cooling,
    lightningProbability,
  ] = f;
  const front = cell(point.x, point.z, phase);
  const cloudCoverage = clamp(cloud * (0.79 + 0.39 * front));
  const intensity = clamp(rain * ease((front + 0.03) / 0.54));
  const base =
    10 + 1.6 * Math.cos(((h - 14) * Math.PI) / 12) + season * 4 - cooling;
  const snowLine = base / 0.0065;
  const temp = temperature(base, point.y);
  const snowFraction = ease((1 - temp) / 2);
  const windSpeed =
    wind *
    (1 +
      gustiness *
        (0.66 * Math.sin(phase * 0.019) + 0.34 * Math.sin(phase * 0.041)));
  const angle = 0.4 + 0.42 * Math.sin(phase * 0.0008);
  const visibility = 1 / (1 + 1.55 * intensity + 0.46 * Math.max(0, mist - 1));
  return {
    kind,
    cloudCoverage,
    regionalCloud: cloud,
    phase,
    intensity,
    precipitation:
      intensity < 0.001 ? "none" : snowFraction > 0.5 ? "snow" : "rain",
    snowFraction,
    snowLine,
    temperature: temp,
    wetness: wet,
    puddleLevel: puddle,
    runoff,
    snowCover: snow,
    windSpeed,
    gustiness,
    windX: Math.cos(angle) * windSpeed,
    windZ: Math.sin(angle) * windSpeed,
    humidity,
    lightningProbability,
    visibility,
    mist,
  };
}
const basin = { x: 0, y: 80, z: 0 };
const slot = 1200,
  day = 86400;
export class WeatherDirector {
  private order: Kind[] = [];
  private duration: number[] = [];
  private forced: Kind | null = null;
  private blend?: { from: number[]; elapsed: number };
  private last: number[] = fronts.clear;
  private water = [0, 0, 0, 0];
  private cacheKey = "";
  private cached = [0, 0, 0, 0];
  time = 7;
  constructor(
    readonly seed = 932,
    readonly season = 0,
  ) {
    const rng = random(seed);
    let k: Kind = "clear";
    // A cyclic day with a morning clearing. Ease out of severe fronts before dawn.
    for (let i = 0; i < 72; i++) {
      const hour = wrap(7 + i / 3);
      const options: Kind[] = next[k];
      const weights: number[] = options.map((n) =>
        n === "fog"
          ? hour < 9
            ? 2
            : 0.25
          : n === "snow"
            ? Math.max(0.08, 0.25 - season)
            : n === "storm"
              ? 1 + Math.max(0, season)
              : n === "drizzle"
                ? 1.3 + season * 0.3
                : 1,
      );
      let ticket = rng() * weights.reduce((a, b) => a + b, 0);
      const chosen =
        options.find((_, j) => (ticket -= weights[j]) <= 0) ?? options[0];
      k =
        i === 0 || i >= 71
          ? "clear"
          : i === 70
            ? "hazy"
            : i === 69
              ? "overcast"
              : chosen;
      this.order.push(k);
      this.duration.push(60 + 120 * rng());
    }
  }
  private front(h: number) {
    const t = wrap(h - 7) * 3600,
      i = Math.floor(t / slot) % 72,
      k = this.order[i];
    const a = fronts[this.order[(i + 71) % 72]],
      b = fronts[k],
      u = ease((t % slot) / this.duration[i]);
    return { k, f: a.map((v, j) => mix(v, b[j], u)) };
  }
  private integrate(w: number[], s: WeatherState, dt: number, h: number) {
    const sun =
      clamp(Math.sin(((h - 6) * Math.PI) / 12)) * (1 - s.cloudCoverage);
    const r = s.intensity * (1 - s.snowFraction);
    w[0] = reservoir(w[0], clamp(r * 2.2), dt, 90, 850 / (1 + 2 * sun));
    w[1] = reservoir(w[1], clamp((r - 0.17) * 1.4), dt, 240, 990 / (1 + sun));
    w[2] = reservoir(w[2], r, dt, 480, 1460);
    w[3] = reservoir(w[3], clamp(s.intensity * 1.6), dt, 300, 1700);
  }
  private sample(h: number, p: Place, k: Kind, f: number[], w: number[]) {
    // Repeat the advection phase continuously at midnight.
    const phase = (day / (2 * Math.PI)) * Math.sin(((h - 7) * Math.PI) / 12);
    return evaluate(
      k,
      f,
      p,
      h,
      this.season,
      phase,
      ...(w as [number, number, number, number]),
    );
  }
  // Integrate fixed 30-second intervals including the previous day. Cache the
  // history at the current cell and interpolate the unfinished interval.
  at(p: Place, h = this.time) {
    const t = wrap(h) * 3600,
      end = Math.floor(t / 30) * 30;
    const key = String(end);
    if (key !== this.cacheKey) {
      const w = [0, 0, 0, 0];
      for (let i = end - 14400; i < end; i += 30) {
        const hour = wrap((i + 15) / 3600),
          { k, f } = this.front(hour);
        this.integrate(w, this.sample(hour, basin, k, f, w), 30, hour);
      }
      this.cached = w;
      this.cacheKey = key;
    }
    const w = this.cached.slice(),
      { k, f } = this.front(h);
    this.integrate(w, this.sample(h, basin, k, f, w), t - end, h);
    return this.sample(h, p, k, f, w);
  }
  getForecast(hours: number, p: Place = { x: 0, y: 150, z: -246 }) {
    return this.at(p, this.time + hours);
  }
  force(k: Kind | null) {
    this.forced = k;
    this.blend = { from: this.last.slice(), elapsed: 0 };
  }
  local(p: Place) {
    return this.forced || this.blend
      ? this.sample(
          this.time,
          p,
          this.forced ?? this.front(this.time).k,
          this.last,
          this.water,
        )
      : this.at(p);
  }
  get override() {
    return this.forced;
  }
  update(h: number, p: Place, dt: number) {
    this.time = h;
    const { k, f } = this.front(h),
      kind = this.forced ?? k;
    const target = this.forced ? fronts[this.forced] : f;
    const blend = this.blend;
    if (blend) {
      blend.elapsed += dt;
      const u = ease(blend.elapsed / 2);
      this.last = target.map((v, j) => mix(blend.from[j], v, u));
      if (u === 1) this.blend = undefined;
    } else this.last = target;
    if (!this.forced && !blend) {
      const s = this.at(p, h);
      this.water = [s.wetness, s.puddleLevel, s.runoff, s.snowCover];
      return s;
    }

    this.integrate(
      this.water,
      this.sample(h, basin, kind, this.last, this.water),
      dt * 60,
      h,
    );
    if (!this.forced && blend) {
      const natural = this.at(p, h);
      const targets = [
        natural.wetness,
        natural.puddleLevel,
        natural.runoff,
        natural.snowCover,
      ];
      const remaining = 2 - blend.elapsed;
      this.water = this.water.map((v, i) =>
        mix(v, targets[i], remaining <= 0 ? 1 : dt / (remaining + dt)),
      );
    }
    return this.sample(h, p, kind, this.last, this.water);
  }
}
