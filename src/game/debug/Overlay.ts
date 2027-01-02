import {controls} from "../postfx/PostFX";
import type { StreamingManager } from "../../sim/stream";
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
} from "../engine";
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
  const stream: StreamingManager = scene.metadata.stream;
  const grid = document.createElement("canvas");
  grid.width = grid.height = 128;
  grid.setAttribute("aria-label", "Streaming cells");
  grid.style.display = "block";
  grid.style.width = grid.style.height = "128px";
  const map = grid.getContext("2d")!;
  const colors = {
    requested: "#c9a17f",
    "loaded-data": "#beb788",
    built: "#aed0cc",
    active: "#87ae86",
    unloading: "#896b64",
    unloaded: "#384343",
  };
  const fields = ["X", "Z"].map((axis, i) => {
    const f = document.createElement("input");
    f.type = "number";
    f.min = "-4039";
    f.max = "4039";
    f.value = String(Math.round(i ? player.z : player.x));
    f.style.width = "5em";
    f.setAttribute("aria-label", "Teleport " + axis);
    return f;
  });
  const jump = document.createElement("button"),
    fast = document.createElement("button");
  jump.textContent = "Teleport";
  fast.textContent = "Flight · 60 m/s";
  jump.onclick = () => {
    if (fields.every((f) => f.value && f.reportValidity()))
      scene.metadata.travel.jump(
        fields[0].valueAsNumber,
        fields[1].valueAsNumber,
      );
  };
  fast.onclick = () =>
    (fast.textContent = scene.metadata.travel.toggle()
      ? "End flight"
      : "Flight · 60 m/s");
  panel.append(grid, "X ", fields[0], " Z ", fields[1], jump, fast);
  const sites = document.createElement("select")
  sites.setAttribute("aria-label","Ruin approach")
  sites.add(new Option("Ruin approach",""))
  const poi=scene.metadata.ruins.poi
  for(const site of poi) sites.add(new Option(site.id+" · "+site.name,site.id))
  sites.onchange=()=>{
    const site=poi[sites.selectedIndex-1]
    if(!site)return
    fields[0].value=String(site.x)
    fields[1].value=String(site.z-10)
  }
  jump.before(sites)
  credits.onclick = async () => {
    rights.hidden = !rights.hidden;
    if (!rights.hidden && !rights.textContent)
      rights.textContent = await fetch("./assets/credits.txt")
        .then((r) => r.text())
        .catch(() => "Credits unavailable");
  };
  const slider = panel.querySelector("input")!;
  const fx=scene.metadata.post; controls(panel,fx,scene,canvas);
  const mist=scene.metadata.mist
  const weather=scene.metadata.weather;weather.controls(panel)
  const air=document.createElement("details")
  air.innerHTML='<summary>Atmosphere</summary><label><input type="checkbox" checked> Mist and clouds</label><label>Density <input type="range" min="0" max="2" value="1" step=".05"></label><label>Cloud cover <input type="range" min="0" max="1" value=".33" step=".01"></label><button>Use weather</button>'
  const [visible,density,cloud]=air.querySelectorAll("input")
  visible.onchange=()=>mist.enabled=visible.checked
  density.oninput=()=>mist.density=density.valueAsNumber
  cloud.oninput=()=>mist.coverage=cloud.valueAsNumber
  air.querySelector("button")!.onclick=()=>{mist.coverage=null;mist.density=1;density.value="1";cloud.value=String(.33+.66*clock.current.cloud);mist.enabled=visible.checked=true}
  panel.querySelector("details")!.after(air)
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
    map.fillStyle = colors.unloaded;
    map.fillRect(0, 0, 128, 128);
    for (const { cell, stage } of stream.live) {
      map.fillStyle = colors[stage];
      map.fillRect((cell.id % 32) * 4, (cell.id >> 5) * 4, 3, 3);
    }
    map.fillStyle = "#fff";
    map.fillRect(63 + player.x / 64, 63 + player.z / 64, 3, 3);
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
      `${scene.metadata.shadows.filter} · ${scene.metadata.shadows.draws} draws · ${scene.metadata.shadows.ms.toFixed(2)} ms submit · lights ${scene.metadata.local.active}/${scene.metadata.local.manager.cap}`,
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
      "XZ " +
        Math.round(player.x) +
        " " +
        Math.round(player.z) +
        " · origin " +
        stream.origin.x +
        " " +
        stream.origin.z,
      stream.live.size +
        " cells · queue " +
        stream.queue.jobs.size +
        " peak " +
        stream.queue.peak,
      stream.ms.toFixed(2) +
        " ms · 10s worst " +
        stream.worst.toFixed(2) +
        " · over " +
        stream.overruns,
      (stream.bytes / 1048576).toFixed(2) +
        " MiB live · " +
        Math.round(stream.rate / 1024) +
        " KiB/s",
      ...Object.entries(stream.queue.cost).map(
        ([key, n]) => key + " " + n.toFixed(2) + " ms",
      ),
      `FX ${fx.hdr?"HDR":"LDR"} · ${fx.msaa}× · ${(fx.bytes/1048576).toFixed(1)} MiB · shed ${fx.pressure}`,
      `Air ${mist.settings.steps?mist.settings.steps+" steps 1/"+mist.settings.divisor:"analytic"} · ${mist.live} sprites + ${scene.getActiveParticles()} particles`,
      `Weather ${weather.state.kind} · ${weather.state.temperature.toFixed(1)} °C · ${weather.rain.count} drops · wet ${weather.state.wetness.toFixed(2)}`,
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
