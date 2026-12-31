import { storage } from "./storage";
import { Engine, WebGPUEngine } from "@babylonjs/core";
import { Adaptive, choose, profiles, valid } from "./quality";
export function device(engine: Engine | WebGPUEngine) {
  const coarse = matchMedia("(pointer:coarse)").matches;
  const renderer = engine.getInfo().renderer || "";
  const texture = Math.min(
    engine.getCaps().maxTextureSize,
    engine instanceof WebGPUEngine
      ? engine.currentLimits.maxTextureDimension2D
      : Infinity,
  );
  const ram = Number(Reflect.get(navigator, "deviceMemory")) || 4,
    cores = navigator.hardwareConcurrency || 4;
  const mobile = coarse || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const auto = choose({
    renderer,
    gpu: engine.isWebGPU,
    texture,
    ram,
    cores,
    pixels: screen.width * screen.height * devicePixelRatio ** 2,
    mobile,
  });
  storage("reach-auto", auto);
  const forced = storage("reach-tier");
  const tier = valid(forced) ? forced : auto;
  const config = profiles[tier];
  const adapt = new Adaptive(config.target);
  const cap = Math.min(
    devicePixelRatio,
    config.dpr,
    1.5,
    Number(storage("maxDPR")) || 1.5,
  );
  let current = 1;
  function resize() {
    engine.setHardwareScalingLevel(1 / (current * cap));
  }
  resize();
  function step(ms: number, moving: boolean) {
    adapt.sample(ms, moving);
    const next = adapt.scale;
    if (next !== current && !moving) {
      current = next;
      resize();
    }
  }
  return {
    tier,
    auto,
    config,
    step,
    adapt,
    summary: [
      renderer,
      texture + "px",
      cores + " cores",
      ram + " GiB class",
      screen.width + "×" + screen.height + " @" + devicePixelRatio,
    ].join(" · "),
  };
}
