import { solar, sunlight, smooth, rad } from "../../../sim/astronomy";
import { clamp } from "../../../sim/height";
const wrap = (v: number) => ((v % 24) + 24) % 24;
export type Weather = {
  visibility:number;flash:number;cellPhase:number;regionalCloud:number;rain:number;puddle:number;snowLine:number;
  wetness:number; snow:number;
  windX:number;windZ:number;
  turbidity: number;
  overcast: number;
  mist: number;
  cloudShadow: number;
};
function sample(hour: number, day: number, weather: Weather) {
  const sun = solar(hour, day),
    y = sun.up;
  const phase = ((day - 81) * 2 * Math.PI) / 29.53059 + 0.31;
  const moon = solar(hour + 12 - (phase * 12) / Math.PI, day + 182.5);
  const yaw = -10 * rad,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  const direct = sunlight(y, weather.turbidity);
  const light = smooth(-0.123, 0.19, y),
    daylight = smooth(-0.025, 0.62, y),
    twilight = Math.exp(-(((y + 0.025) / 0.094) ** 2));
  const moonlight = smooth(-0.04, 0.35, moon.up) * (1 + Math.cos(phase)) * 0.5;
  const cloud = clamp(weather.overcast),
    haze = weather.turbidity;
  const flux =
    smooth(-0.02, 0.105, y) *
    (1.35 - 0.45 * daylight + 0.2 * smooth(0.62, 0.87, y)) *
    (1 - 0.85 * cloud) *
    weather.cloudShadow;
  const bounce =
    0.22 + 0.32 * light + 0.045 * daylight + 0.375 * smooth(0.62, 0.87, y);
  const exposure = 1.16 + .025*cloud - 0.18 * clamp(0.4 * bounce + 0.6 * flux * direct.g);
  const r = 0.067 + 0.667 * light + 0.085 * daylight + 0.24 * twilight;
  const g = 0.095 + 0.689 * light + 0.085 * daylight + 0.095 * twilight;
  const b = 0.159 + 0.714 * light + 0.034 * daylight + 0.103 * twilight;
  const dim=1-.28*cloud-.11*weather.rain
  const diffuse=.09*cloud*light+weather.flash
  return {windX:weather.windX,windZ:weather.windZ,
    sx: sun.east * s + sun.north * c,
    sy: y,
    sz: sun.east * c - sun.north * s,
    mx: moon.east * s + moon.north * c,
    my: moon.up,
    mz: moon.east * c - moon.north * s,
    phase,
    moonlight,
    light,
    daylight,
    twilight,
    haze,
    cloud,
    sr: direct.r,
    sg: direct.g,
    sb: direct.b,
    flux,
    exposure,
    ar: diffuse + bounce * dim * (0.53 + 0.34 * light),
    ag: diffuse + bounce * dim * (0.77 + 0.16 * light),
    ab: diffuse + bounce * dim * (1.22 - 0.22 * light),
    hr: r*dim+weather.flash,
    hg: g*dim+weather.flash,
    hb: b*dim+weather.flash,
    fr: r*dim+weather.flash,
    fg: g*dim+weather.flash,
    fb: b*dim+weather.flash,
    fog: 1/weather.visibility*(0.00077 + 0.00028 * haze + 0.00045 * cloud) * (1 - 0.23 * daylight),
    mist: weather.mist * (0.25 + 0.69 * (1 - daylight) + 0.38 * twilight),
  };
}
export type Lighting = ReturnType<typeof sample>;
export class AtmosphereState {
  time = 7;
  dayOfYear = 81;
  scale = 1;
  weather: Weather = { visibility:1,flash:0,cellPhase:0,regionalCloud:0,rain:0,puddle:0,snowLine:1600,wetness:0,snow:0, windX:.8,windZ:.34,turbidity: 1.1, overcast: 0, mist: 1, cloudShadow: 1 };
  current = sample(this.time, this.dayOfYear, this.weather);
  private a = { ...this.current };
  private b = { ...this.current };
  private elapsed = 0;
  private keys = Object.keys(this.current) as (keyof Lighting)[];
  private listeners = new Set<(s: Lighting) => void>();
  constructor() {
    this.setTimeOfDay(this.time);
  }
  subscribe(fn: (s: Lighting) => void) {
    this.listeners.add(fn);
    fn(this.current);
    return () => this.listeners.delete(fn);
  }
  setTimeOfDay(hour: number) {
    this.time = wrap(hour);
    this.elapsed = 0;
    this.a = sample(this.time, this.dayOfYear, this.weather);
    this.b = sample(this.time + this.scale / 600, this.dayOfYear, this.weather);
    this.interpolate();
  }
  setTimeScale(rate: number) {
    this.scale = rate;
    this.setTimeOfDay(this.time);
  }
  setWeather(update: Partial<Weather>) {
    Object.assign(this.weather, update);
    this.setTimeOfDay(this.time);
  }
  advance(seconds: number) {
    if (!this.scale) return;
    this.time = wrap(this.time + (seconds * this.scale) / 60);
    this.elapsed += seconds;
    if (this.elapsed >= 0.1) {
      this.elapsed %= 0.1;
      const t = this.time - (this.elapsed * this.scale) / 60;
      this.a = this.b;
      this.b = sample(
        t + (0.1 * this.scale) / 60,
        this.dayOfYear,
        this.weather,
      );
      if (seconds > 0.1) this.a = sample(t, this.dayOfYear, this.weather);
    }
    this.interpolate();
  }
  private interpolate() {
    const t = this.elapsed * 10;
    for (const k of this.keys)
      this.current[k] = this.a[k] + (this.b[k] - this.a[k]) * t;
    for (const fn of this.listeners) fn(this.current);
  }
}
