import { webKit } from "../config/quality";
import { guardSoftShadows } from "./atmosphere/ShadowShaders";
import {
  Scene,
  Vector3,
  HemisphericLight,
  DirectionalLight,
  ShadowGenerator,
  CascadedShadowGenerator,
} from "../engine";
import {MistState} from "../atmosphere/mist/MistState"
import { smooth } from "../../sim/astronomy";
import { AtmosphereState } from "./atmosphere/AtmosphereState";
import { installAerial } from "./atmosphere/Aerial";
import { dome } from "./atmosphere/Dome";
export function dawn(scene: Scene, state: AtmosphereState) {
  guardSoftShadows();
  installAerial();
  scene.fogMode = Scene.FOGMODE_EXP2;
  const ambient = new HemisphericLight("sky", Vector3.Up(), scene);
  const sun = new DirectionalLight("key", new Vector3(0.2, -0.25, -0.9), scene);
  const q = scene.metadata.device.config,
    phone = q.water === "mobile";
  let shadow: ShadowGenerator;
  try {
    if (!CascadedShadowGenerator.IsSupported) throw Error("CSM unsupported");
    const csm = new CascadedShadowGenerator(
      q.map,
      sun,
      true,
      scene.activeCamera,
    );
    csm.numCascades = q.cascades;
    csm.shadowMaxZ = q.range;
    csm.lambda = 0.78;
    csm.stabilizeCascades = true;
    csm.cascadeBlendPercentage = 0.14;
    csm.depthClamp = true;
    csm.autoCalcDepthBounds = false;
    shadow = csm;
  } catch {
    sun.shadowFrustumSize = 192;
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = 450;
    shadow = new ShadowGenerator(q.map, sun);
  }
  const engine = scene.getEngine();
  const desktop =
    !phone &&
    !matchMedia("(pointer:coarse)").matches &&
    !/Android|iPhone|iPad/.test(navigator.userAgent);
  const pcss = desktop && !webKit(navigator.userAgent) && !engine.isWebGPU;
  if (pcss) {
    shadow.useContactHardeningShadow = true;
    shadow.contactHardeningLightSizeUVRatio = 0.016;
  } else shadow.usePercentageCloserFiltering = true;
  const metrics = (scene.metadata.shadows = {
    filter: pcss ? "PCSS" : "PCF",
    draws: 0,
    ms: 0,
  });
  const rt = shadow.getShadowMap();
  let begin = 0,
    draws = 0;
  rt?.onBeforeBindObservable.add(() => {
    begin = performance.now();
    draws = engine._drawCalls.current;
  });
  rt?.onAfterUnbindObservable.add(() => {
    metrics.draws = engine._drawCalls.current - draws;
    metrics.ms = performance.now() - begin;
  });
  shadow.filteringQuality =
    pcss || q.cascades === 2
      ? ShadowGenerator.QUALITY_LOW
      : ShadowGenerator.QUALITY_MEDIUM;
  shadow.bias = 0.00016;
  shadow.normalBias = 0.025;
  scene.metadata.mist=new MistState(scene,state,shadow);
  dome(scene, state);

  const horizonSun = (scene.metadata.horizonSun = new Vector3());
  state.subscribe((s) => {
    const night = s.sy < -0.05;
    horizonSun.set(s.sx, s.sy, s.sz);
    scene.fogStart = s.sx * s.light;
    scene.fogEnd = s.sz * s.light;
    scene.fogDensity = s.fog;
    scene.fogColor.set(s.fr, s.fg, s.fb);
    ambient.diffuse.set(s.ar, s.ag, s.ab);
    ambient.groundColor.set(s.ar * 0.48, s.ag * 0.48, s.ab * 0.53);
    ambient.intensity = s.exposure;
    sun.direction
      .set(
        night ? -s.mx : -s.sx,
        -Math.max(0.025, night ? s.my : s.sy),
        night ? -s.mz : -s.sz,
      )
      .normalize();
    if (night) sun.diffuse.set(0.48, 0.64, 0.97);
    else sun.diffuse.set(s.sr, s.sg, s.sb);
    sun.intensity =
      s.exposure *
      (night ? 0.31 * s.moonlight * smooth(-0.05, -0.12, s.sy) : s.flux);
  });
  state.setTimeOfDay(state.time);
  return { sun, shadow, phone };
}
