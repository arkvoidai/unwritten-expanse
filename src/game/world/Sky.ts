import {
  Scene,
  MeshBuilder,
  Vector3,
  Color3,
  HemisphericLight,
  DirectionalLight,
  ShadowGenerator,
  CascadedShadowGenerator,
  StandardMaterial,
  RawTexture,
  Texture,
} from "@babylonjs/core";
import { noise, clamp } from "../../sim/height";
import { smooth } from "../../sim/astronomy";
import { AtmosphereState } from "./atmosphere/AtmosphereState";
import { installAerial } from "./atmosphere/Aerial";
import { dome } from "./atmosphere/Dome";
export function dawn(scene: Scene, state: AtmosphereState) {
  installAerial();
  scene.fogMode = Scene.FOGMODE_EXP2;
  const ambient = new HemisphericLight("sky", Vector3.Up(), scene);
  const sun = new DirectionalLight("key", new Vector3(0.2, -0.25, -0.9), scene);
  const phone = matchMedia("(pointer:coarse)").matches;
  let shadow: ShadowGenerator;
  try {
    if (!CascadedShadowGenerator.IsSupported) throw Error("CSM unsupported");
    const csm = new CascadedShadowGenerator(
      phone ? 1024 : 1536,
      sun,
      true,
      scene.activeCamera,
    );
    csm.numCascades = phone ? 3 : 4;
    csm.shadowMaxZ = phone ? 150 : 400;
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
    shadow = new ShadowGenerator(1024, sun);
  }
  shadow.usePercentageCloserFiltering = true;
  shadow.filteringQuality = phone
    ? ShadowGenerator.QUALITY_LOW
    : ShadowGenerator.QUALITY_MEDIUM;
  shadow.bias = 0.00016;
  shadow.normalBias = 0.025;
  dome(scene, state);
  const mist: StandardMaterial[] = [];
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
    for (let i = 0; i < mist.length; i++) {
      const m = mist[i];
      m.alpha = (0.21 - i * 0.011) * s.mist;
      m.emissiveColor.set(s.fr * 1.1, s.fg * 1.08, s.fb * 1.03);
    }
  });
  const rgba = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 65536; i++) {
    const x = i % 256,
      z = i >> 8;
    rgba.set(
      [
        255,
        255,
        255,
        clamp(
          0.5 +
            0.33 * noise(x / 23, z / 13) +
            0.18 * noise(x / 9, z / 6) +
            0.075 * noise(x / 3, z / 2),
        ) * 255,
      ],
      4 * i,
    );
  }
  const clouds = RawTexture.CreateRGBATexture(
    rgba,
    256,
    256,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  clouds.hasAlpha = true;
  for (let i = 0; i < 15; i++) {
    const sheet = MeshBuilder.CreateGround(
      "vapour",
      { width: 4100, height: 4100 },
      scene,
    );
    sheet.position.y = 53 + i * 2.3;
    sheet.position.x = i * 6;
    const fog = new StandardMaterial("mist", scene);
    fog.disableLighting = true;
    fog.emissiveColor = new Color3(0.97, 0.963, 0.943);
    fog.opacityTexture = clouds;
    fog.alpha = 0.22 - i * 0.012;
    fog.backFaceCulling = false;
    mist.push(fog);
    sheet.material = fog;
  }
  state.setTimeOfDay(state.time);
  return { sun, shadow, phone };
}
