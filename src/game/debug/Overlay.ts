import { Scene, SceneInstrumentation } from "@babylonjs/core";
export function overlay(
  scene: Scene,
  canvas: HTMLCanvasElement,
  reason: string,
) {
  const e = scene.getEngine(),
    stats = new SceneInstrumentation(scene);
  const panel = document.createElement("aside");
  panel.hidden = true;
  panel.innerHTML =
    "<pre></pre><button>Copy report</button><button>Capture PNG</button>";
  document.body.append(panel);
  const out = panel.querySelector("pre")!,
    [copy, capture] = panel.querySelectorAll("button");
  const metrics = () => ({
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
    out.textContent = [
      e.isWebGPU ? "WebGPU" : "WebGL 2",
      e.getFps().toFixed(1) + " fps · " + e.getDeltaTime().toFixed(1) + " ms",
      m.draws + " draws · " + m.triangles + " triangles",
      m.scale.toFixed(2) + "× resolution",
      reason,
      scene.metadata.textureFallback ? "Vertex fallback" : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  return { metrics, toggle: () => (panel.hidden = !panel.hidden) };
}
