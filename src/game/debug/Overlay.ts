import {memory} from "./memory"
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
      scene.metadata.textureFallback ? "Vertex fallback" : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  return { memory:()=>memory(scene),metrics, toggle: () => (panel.hidden = !panel.hidden) };
}
