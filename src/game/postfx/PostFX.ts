import { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
import "@babylonjs/core/Shaders/postprocess.vertex";
import { Engine, RawTexture, Scene, ShaderStore, Texture } from "../engine";
import type { Tier } from "../config/quality";
import type { AtmosphereState } from "../world/atmosphere/AtmosphereState";
import { enabled, exposure, plan, weights, type Pass, passes } from "./grade";
import { composite, occlusion } from "./shaders";
import { smallMirror } from "./mirror";
declare const __GRADE__: string;
export type GameplayState = {
  mode: "play" | "dialogue" | "cinematic";
  focus: number;
  forest: number;
};
export class PostFXGraph {
  constructor(readonly scene: Scene) {}
  apply(tier: Tier, atmosphere: AtmosphereState, gameplay: GameplayState) {
    const scene = this.scene,
      camera = scene.activeCamera!,
      engine = scene.getEngine(),
      caps = engine.getCaps();
    const mobile =
      matchMedia("(pointer:coarse)").matches ||
      /Android|iPhone|iPad/.test(navigator.userAgent);
    const hdr = !!(
      caps.textureHalfFloatRender &&
      caps.textureHalfFloatLinearFiltering &&
      caps.textureHalfFloat
    );
    // MAX_SAMPLES is a global limit. Check the actual half-float colour format.
    let samples = caps.maxMSAASamples;
    if (!engine.isWebGPU && !mobile && hdr && samples >= 4) {
      const gl = engine.getRenderingCanvas()?.getContext("webgl2");
      if (
        !gl
          ?.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
          ?.includes(4)
      )
        samples = 1;
    }
    const profile = plan(
      tier,
      mobile,
      hdr,
      !!(caps.textureFloatRender || caps.textureHalfFloatRender),
      samples,
    );
    const type = hdr
      ? Engine.TEXTURETYPE_HALF_FLOAT
      : Engine.TEXTURETYPE_UNSIGNED_BYTE;
    const lut = RawTexture.CreateRGBATexture(
      Uint8Array.from(atob(__GRADE__), (c) => c.charCodeAt(0)),
      256,
      64,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    lut.anisotropicFilteringLevel = 1; // Never filter across unrelated blue slices.
    lut.wrapU = lut.wrapV = Texture.CLAMP_ADDRESSMODE;
    const state = { ...profile.defaults };
    const control = {
      tier,
      hdr,
      profile,
      state,
      gameplay,
      split: false,
      bypass: false,
      pressure: 0,
      msaa: 1,
      bytes: 0,
      mirror: profile.desktop ? smallMirror : undefined,
    };
    const on = (p: Pass) => state[p] && enabled(p, control.pressure);
    ShaderStore.ShadersStore.reachFinalPixelShader = composite;
    ShaderStore.ShadersStore.reachContactPixelShader = occlusion;
    const depth = profile.ao
      ? scene.enableDepthRenderer(
          camera,
          true,
          profile.desktop,
          Texture.NEAREST_SAMPLINGMODE,
          true,
        )
      : null;
    const ao = depth
      ? new PostProcess(
          "Contact",
          "reachContact",
          ["strideUV", "projection"],
          ["sceneZ"],
          1,
          null,
          Texture.BILINEAR_SAMPLINGMODE,
          engine,
          false,
          profile.desktop ? "#define HORIZONS" : null,
          type,
        )
      : null;
    if (ao && depth)
      ao.onApply = (e) => {
        e.setTexture("sceneZ", depth.getDepthMap());
        e.setFloat2("strideUV", 1 / ao.width, 1 / ao.height);
        e.setFloat("projection", ao.height / (2 * Math.tan(camera.fov * 0.5)));
      };
    const finish = (ratio: number) =>
      new PostProcess(
        "Film",
        "reachFinal",
        ["modes", "lens", "look", "params", "pixel", "lowPixel", "compare"],
        ["sourceRGB", "sceneZ", "atlas"],
        ratio,
        null,
        Texture.BILINEAR_SAMPLINGMODE,
        engine,
        false,
        null,
        ratio === 1 ? type : Engine.TEXTURETYPE_UNSIGNED_BYTE,
      );
    const direct = finish(1),
      resolve = ao ? finish(profile.ao) : direct;
    let useAO = false;
    const bind = (pass: PostProcess) => {
      pass.onApply = (e) => {
        const source = useAO ? ao! : direct;
        const w = source.width,
          h = source.height;
        const a = atmosphere.current;
        const [warm, noon, night] = weights(a.light, a.daylight);
        const indoor = scene.metadata.local.sky.y;
        const focus = on("dof") && gameplay.mode !== "play" && depth;
        e.setTextureFromPostProcess("sourceRGB", source);
        e.setTexture("sceneZ", depth?.getDepthMap() ?? lut);
        e.setTexture("atlas", lut);
        e.setFloat2("pixel", 1 / w, 1 / h);
        e.setFloat2("lowPixel", 1 / pass.width, 1 / pass.height);
        e.setFloat("compare", control.bypass ? 2 : control.split ? 0.5 : -1);
        e.setFloat4(
          "modes",
          +on("tone"),
          on("bloom") ? 0.046 : 0,
          useAO && on("ao")
            ? 0.45 + 0.25 * Math.max(indoor, gameplay.forest)
            : 0,
          +(on("aa") && source.samples === 1),
        );
        e.setFloat4(
          "lens",
          on("lens") ? 0.042 : 0,
          on("grain") ? 0.004 : 0,
          focus ? 1 : 0,
          +on("fringe"),
        );
        e.setFloat4("look", warm, noon, night, +on("grade"));
        e.setFloat4(
          "params",
          exposure(a.exposure),
          gameplay.focus,
          +on("dither"),
          0,
        );
        control.bytes =
          65536 +
          w *
            h *
            ((hdr ? 8 : 4) + 4) *
            (source.samples > 1 ? source.samples + 1 : 1) +
          (depth && !scene.metadata.mistDepth ? w * h * 8 : 0) +
          (useAO ? pass.width * pass.height * 4 : 0);
      };
    };
    bind(direct);
    if (ao) bind(resolve);
    camera.attachPostProcess(direct, 0);
    scene.onBeforeRenderObservable.add(() => {
      const adapt = scene.metadata.device.adapt;
      control.pressure = adapt.postLoss;
      const wanted = !!ao && on("ao");
      if (depth && !scene.metadata.mistDepth)
        depth.enabled = wanted || (gameplay.mode !== "play" && on("dof"));
      if (wanted !== useAO) {
        if (useAO) {
          camera.detachPostProcess(ao!);
          camera.detachPostProcess(resolve);
          camera.attachPostProcess(direct, 0);
        } else {
          camera.detachPostProcess(direct);
          camera.attachPostProcess(ao!, 0);
          camera.attachPostProcess(resolve, 1);
        }
        useAO = wanted;
      }
      const first = useAO ? ao! : direct;
      const samples = on("aa") ? profile.msaa : 1;
      if (first.samples !== samples) first.samples = samples;
      control.msaa = first.samples;
    });
    return Object.assign(control, {
      ready: () =>
        direct.isReady() && resolve.isReady() && (!ao || ao.isReady()),
    });
  }
}
export type Effects = ReturnType<PostFXGraph["apply"]>;
export function controls(
  panel: HTMLElement,
  fx: Effects,
  scene: Scene,
  canvas: HTMLCanvasElement,
) {
  const group = document.createElement("details");
  group.innerHTML = "<summary>Image · compare</summary>";
  function toggle(name: string, value: boolean, change: (b: boolean) => void) {
    const label = document.createElement("label"),
      input = document.createElement("input");
    input.type = "checkbox";
    input.checked = value;
    input.onchange = () => change(input.checked);
    label.append(input, " " + name);
    group.append(label);
  }
  toggle("Split A/B", false, (b) => (fx.split = b));
  toggle("Original", false, (b) => (fx.bypass = b));
  if (fx.profile.ao)
    toggle(
      "Cinematic preview",
      false,
      (b) => (fx.gameplay.mode = b ? "cinematic" : "play"),
    );
  for (const p of passes) {
    if (
      ((p === "ao" || p === "dof") && !fx.profile.ao) ||
      (p === "bloom" && !fx.hdr)
    )
      continue;
    toggle(p, fx.state[p], (b) => (fx.state[p] = b));
  }
  const raw = document.createElement("button");
  raw.textContent = "Capture original";
  raw.onclick = () => {
    const old = fx.bypass;
    fx.bypass = true;
    scene.onAfterRenderObservable.addOnce(() => {
      fx.bypass = old;
      const a = document.createElement("a");
      a.href = canvas.toDataURL();
      a.download = "Reach-original.png";
      a.click();
    });
  };
  group.append(raw);
  panel.querySelector("pre")!.after(group);
}
