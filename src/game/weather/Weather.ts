import plan from "../../../tools/world-gen/plan.json";
import type { Scene, ShadowGenerator } from "../engine";
import { stride, heights, tile, type Grove } from "../../sim/ecology";
import type { Heightfield } from "../../sim/height";
import type { Water } from "../../sim/water";
import type { AtmosphereState } from "../world/atmosphere/AtmosphereState";
import { storage } from "../config/storage";
import {
  WeatherDirector,
  types,
  labels,
  sheltered,
  windGain,
  type Kind,
  type Place,
  type WeatherState,
} from "./Director";
import { Lightning } from "./Lightning";
import { Precipitation } from "./Precipitation";
type WeatherEvent =
  "rainStarted" | "snowStarted" | "stormApproaching" | "thunder";
export class Weather {
  readonly director = new WeatherDirector(plan.seed);
  state: WeatherState;
  readonly rain: Precipitation;
  readonly lightning: Lightning;
  readonly audio = { rain: 0, wind: 0, shelter: 0 };
  readonly wind = { x: 0, z: 0 };
  reduced = storage("reach-soft-flash") !== "full";
  elapsed = 0;
  cover = 0;
  private events = new EventTarget();
  constructor(
    readonly scene: Scene,
    readonly air: AtmosphereState,
    readonly shadow: ShadowGenerator,
    h: Heightfield,
    readonly water: Water,
    readonly grove: Grove,
  ) {
    this.state = this.director.at(scene.activeCamera!.position, air.time);
    this.rain = new Precipitation(scene, h, water);
    this.lightning = new Lightning(scene, h, (d) => this.emit("thunder", d));
  }
  on(name: WeatherEvent, fn: (event: CustomEvent) => void) {
    const cb = fn as EventListener;
    this.events.addEventListener(name, cb);
    return () => this.events.removeEventListener(name, cb);
  }
  private emit(name: WeatherEvent, distance = 0) {
    this.events.dispatchEvent(
      new CustomEvent(name, { detail: { state: this.state, distance } }),
    );
  }
  at(p: Place) {
    return this.director.local(p);
  }
  getForecast(hours: number, at: Place = this.scene.activeCamera!.position) {
    return this.director.getForecast(hours, at);
  }
  force(k: Kind | null) {
    this.director.force(k);
  }
  canopy(p: Place) {
    const { plants, offsets } = this.grove;
    let amount = 0;
    for (let z = -5; z <= 5; z += 10)
      for (let x = -5; x <= 5; x += 10) {
        const t = tile(p.x + x, p.z + z);
        if (
          t < 0 ||
          t >= 1024 ||
          Math.max(Math.abs(p.x + x), Math.abs(p.z + z)) >= 2048
        )
          continue;
        if (
          (x === 5 && t === tile(p.x - 5, p.z + z)) ||
          (z === 5 && t === tile(p.x + x, p.z - 5))
        )
          continue;
        for (
          let i = offsets[t] * stride;
          i < offsets[t + 1] * stride;
          i += stride
        ) {
          const k = plants[i + 5],
            size = plants[i + 3];
          if (k > 4 || plants[i + 1] + size * heights[k] < p.y) continue;
          const r = size * (k === 3 ? 1.45 : 3.4);
          amount += Math.max(
            0,
            1 - ((plants[i] - p.x) ** 2 + (plants[i + 2] - p.z) ** 2) / (r * r),
          );
        }
      }
    return amount;
  }
  update(dt: number, player: Place) {
    const c = this.scene.activeCamera!.position,
      previous = this.state;
    const s = (this.state = this.director.update(this.air.time, player, dt));
    this.elapsed += dt;
    this.cover = sheltered(
      c.x,
      c.y,
      c.z,
      this.canopy(c),
      !!this.scene.metadata.stream?.indoor,
    );
    const under = this.scene.fogDensity > 0.02;
    this.lightning.update(
      dt,
      s.lightningProbability,
      this.reduced,
      under ? 1 : this.cover,
    );
    this.audio.rain = s.intensity;
    this.audio.wind = s.windSpeed;
    this.audio.shelter = this.cover;
    this.wind.x = s.windX;
    this.wind.z = s.windZ;
    this.water.runoff = s.runoff;
    this.rain.update(s, this.elapsed, this.cover, under);
    const gain = windGain(s.windSpeed) / Math.max(0.01, s.windSpeed);
    this.air.setWeather({
      overcast: s.cloudCoverage,
      cloudShadow: 1 - 0.58 * s.cloudCoverage,
      turbidity: 1.1 + 0.9 * s.cloudCoverage + 0.6 * (s.mist - 1),
      mist: s.mist,
      wetness: s.wetness,
      windX: s.windX * gain,
      windZ: s.windZ * gain,
      snow: s.snowCover,
      snowLine: s.snowLine,
      puddle: s.puddleLevel,
      rain: s.intensity * (1 - s.snowFraction),
      visibility: s.visibility,
      flash: this.lightning.brightness,
      cellPhase: s.phase,
      regionalCloud: s.regionalCloud,
    });
    this.shadow.setDarkness(0.83 * s.cloudCoverage);
    if (
      previous.precipitation !== s.precipitation &&
      s.precipitation !== "none"
    )
      this.emit(s.precipitation === "rain" ? "rainStarted" : "snowStarted");
    if (
      previous.lightningProbability <= 0.005 &&
      s.lightningProbability > 0.005
    )
      this.emit("stormApproaching");
  }
  controls(panel: HTMLElement) {
    const group = document.createElement("details");
    group.innerHTML =
      '<summary>Weather</summary><select aria-label="Weather type"></select><label><input type="checkbox"> Reduce flashes</label>';
    const choice = group.querySelector("select")!,
      soft = group.querySelector("input")!;
    choice.add(new Option("Regional forecast", ""));
    types.forEach((k, i) => choice.add(new Option(labels[i], k)));
    choice.onchange = () => this.force((choice.value as Kind) || null);
    soft.checked = this.reduced;
    soft.onchange = () => {
      this.reduced = soft.checked;
      storage("reach-soft-flash", soft.checked ? "soft" : "full");
    };
    panel.querySelector("pre")!.after(group);
  }
}
