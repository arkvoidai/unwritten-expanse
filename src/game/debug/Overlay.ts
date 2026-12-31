import { Flight } from "./Flight";
import { log, restart } from "../lifecycle";
import { storage } from "../config/storage";
import { tiers } from "../config/quality";
import type { CharacterController } from "../../sim/motion";
import { memory } from "./memory";
import type { AtmosphereState } from "../world/atmosphere/AtmosphereState";
import {
  Scene,
  SceneInstrumentation,
  ShadowGenerator,
  CascadedShadowGenerator,
} from "@babylonjs/core";
export function overlay(
  scene: Scene,
  canvas: HTMLCanvasElement,
  reason: string,
  clock: AtmosphereState,
  shadow: ShadowGenerator,
  player: CharacterController,
) {
  const e = scene.getEngine(),
    stats = new SceneInstrumentation(scene);
  stats.captureFrameTime = true;
  const panel = document.createElement("aside");
  panel.hidden = true;
  panel.innerHTML =
    "<pre></pre><label>Time <input type=range min=0 max=23.99 step=0.01 aria-label=Time></label><br><button>Copy report</button><button>Capture PNG</button><br><button>Pause</button><button>Bias</button><button>Splits</button>";
  document.body.append(panel);
  const out = panel.querySelector("pre")!,
    [copy, capture, pause, bias, splits] = panel.querySelectorAll("button");
  const quality = scene.metadata.device,
    flight = new Flight();
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Quality");
  for (const name of ["auto", ...tiers]) select.add(new Option(name, name));
  select.value = storage("reach-tier") || "auto";
  select.onchange = () => {
    storage("reach-tier", select.value);
    restart(player);
  };
  const run = document.createElement("button");
  run.textContent = "Performance run · 30s";
  run.onclick = () => {
    if (flight.active) flight.active = false;
    else flight.begin();
  };
  const graph = document.createElement("canvas");
  graph.width = 240;
  graph.height = 32;
  graph.setAttribute("aria-label", "Frame time in ms");
  const ctx = graph.getContext("2d")!;
  panel.append(graph, select, run);
  let mem = memory(scene),
    updated = 0;
  const credits = document.createElement("button"),
    rights = document.createElement("pre");
  credits.textContent = "Credits";
  rights.hidden = true;
  rights.style.whiteSpace = "pre-wrap";
  rights.style.overflowWrap = "anywhere";
  panel.append(credits, rights);
  credits.onclick = async () => {
    rights.hidden = !rights.hidden;
    if (!rights.hidden && !rights.textContent)
      rights.textContent = await fetch("./assets/credits.txt")
        .then((r) => r.text())
        .catch(() => "Credits unavailable");
  };
  const slider = panel.querySelector("input")!;
  const freeze = () => {
    clock.setTimeScale(0);
    pause.textContent = "Resume";
  };
  slider.oninput = () => {
    freeze();
    clock.setTimeOfDay(slider.valueAsNumber);
  };
  pause.onclick = () => {
    if (clock.scale) freeze();
    else {
      clock.setTimeScale(1);
      pause.textContent = "Pause";
    }
  };
  bias.onclick = () => {
    shadow.normalBias = shadow.normalBias ? 0.0 : 0.025;
    shadow.bias = shadow.normalBias ? 0.00016 : 0;
  };
  if (shadow instanceof CascadedShadowGenerator)
    splits.onclick = () => (shadow.debug = !shadow.debug);
  else splits.hidden = true;
  window.addEventListener("keydown", (e) => {
    if (e.code === "BracketRight" || e.code === "BracketLeft")
      clock.setTimeOfDay(clock.time + (e.code === "BracketRight" ? 1 : -1));
  });
  const metrics = () => ({
    frameMs: stats.frameTimeCounter.current,
    draws: stats.drawCallsCounter.current,
    triangles: Math.round(scene.getActiveIndices() / 3),
    scale: 1 / e.getHardwareScalingLevel(),
  });
  copy.onclick = () => navigator.clipboard.writeText(out.textContent || "");
  capture.onclick = () =>
    scene.onAfterRenderObservable.addOnce(() => {
      const a = document.createElement("a");
      a.download = "Veilspine.png";
      a.href = canvas.toDataURL("image/png");
      a.click();
    });
  scene.onAfterRenderObservable.add(() => {
    if (panel.hidden) return;
    const m = metrics();
    if (performance.now() - updated > 1500) {
      mem = memory(scene);
      updated = performance.now();
    }
    run.textContent = flight.active ? "Stop flight" : "Performance run · 30s";
    ctx.drawImage(graph, -2, 0);
    ctx.clearRect(238, 0, 2, 32);
    ctx.fillStyle = e.getDeltaTime() > 34 ? "#e3b197" : "#bad3bf";
    ctx.fillRect(238, 32, 2, -Math.min(32, e.getDeltaTime() * 0.45));
    slider.value = String(clock.time);
    pause.textContent = clock.scale ? "Pause" : "Resume";
    const mins = Math.floor(clock.time * 60);
    const v = scene.metadata.vegetation;
    out.textContent = [
      Math.floor(mins / 60) +
        ":" +
        String(mins % 60).padStart(2, "0") +
        " · " +
        (shadow instanceof CascadedShadowGenerator
          ? shadow.numCascades + " cascades"
          : "single") +
        " · bias " +
        shadow.normalBias,
      e.isWebGPU ? "WebGPU" : "WebGL 2",
      e.getFps().toFixed(1) + " fps · " + e.getDeltaTime().toFixed(1) + " ms",
      m.draws + " draws · " + m.triangles + " triangles",
      v.instances + " plants · " + v.triangles + " tris",
      v.cpu.toFixed(2) + " ms flora · peak " + v.peak.toFixed(2),
      m.scale.toFixed(2) + "× resolution",
      scene.metadata.hero?.loader.status,
      scene.metadata.hero?.anim.history.slice(-5).join(" → "),
      reason,
      quality.tier +
        " · step " +
        quality.adapt.group +
        " · " +
        mem.chunks +
        " terrain chunks",
      quality.summary,
      "Est. MiB textures " +
        (mem.textures / 1048576).toFixed(1) +
        " · geometry " +
        (mem.geometry / 1048576).toFixed(1) +
        " · animation " +
        (mem.animation / 1048576).toFixed(2),
      "First render " +
        Math.round(scene.metadata.first || 0) +
        " ms · ready " +
        Math.round(scene.metadata.ready || 0) +
        " ms",
      flight.result,
      ...log,
      scene.metadata.textureFallback ? "Vertex fallback" : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  return {
    flight,
    memory: () => memory(scene),
    metrics,
    toggle: () => (panel.hidden = !panel.hidden),
  };
}
