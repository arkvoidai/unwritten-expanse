import { webKit } from "../config/quality";
import { guardSoftShadows } from "./atmosphere/ShadowShaders";
import {
  Scene,
  MeshBuilder,
  Vector3,
  ShaderMaterial,
  Vector2,
  HemisphericLight,
  DirectionalLight,
  ShadowGenerator,
  CascadedShadowGenerator,
  RawTexture,
  Texture,
} from "../engine";
import { noise, clamp } from "../../sim/height";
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
  if (!phone && scene.getEngine().getCaps().textureFloatRender) {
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
    scene.metadata.mistDepth=true;
    const depth = scene
      .enableDepthRenderer(
        scene.activeCamera,
        true,
        true,
        Texture.NEAREST_SAMPLINGMODE,
        true,
      )
      .getDepthMap();
    const m = new ShaderMaterial(
      "Sunrise mist",
      scene,
      {
        vertexSource: `precision highp float;
 attribute vec3 position;uniform mat4 worldViewProjection,world;uniform vec3 mapOrigin;
 varying vec3 atPoint;
 void main(){atPoint=mapOrigin+(world*vec4(position,1.)).xyz;gl_Position=worldViewProjection*vec4(position,1.);}`,
        fragmentSource: `precision highp float;
 varying vec3 atPoint;uniform vec2 extent,drift;uniform vec3 hue;
 uniform sampler2D veil,opaque;
 void main(){
 vec2 uv=gl_FragCoord.xy/extent;
 #ifdef WEBGPU
 uv.y=1.-uv.y;
 #endif
 float behind=texture2D(opaque,uv).r;
 float dist=1./gl_FragCoord.w;
 float softness=smoothstep(0.,36.,behind-dist)*smoothstep(7.,105.,dist);
 vec2 pos=atPoint.xz*.00094+atPoint.y*.005;
 float clouds=texture2D(veil,pos+drift.x*vec2(.002,.0006)).a;
 float edge=1.-smoothstep(820.,1780.,length(atPoint.xz));
 gl_FragColor=vec4(pow(max(hue,vec3(0.)),vec3(2.2)),.32*drift.y*clouds*softness*edge);
 }`,
      },
      {
        attributes: ["position"],
        uniforms: [
          "worldViewProjection",
          "world",
          "mapOrigin",
          "extent",
          "drift",
          "hue",
        ],
        samplers: ["veil", "opaque"],
        needAlphaBlending: true,
      },
    );
    m.setVector3("mapOrigin", scene.activeCamera!.position)
      .setTexture("veil", clouds)
      .setTexture("opaque", depth);
    m.backFaceCulling = false;
    m.disableDepthWrite = true;
    clouds.wrapU = clouds.wrapV = Texture.WRAP_ADDRESSMODE;
    const extent = new Vector2(),
      drift = new Vector2();
    scene.onBeforeRenderObservable.add(() => {
      const engine = scene.getEngine();
      drift.x += Math.min(0.1, engine.getDeltaTime() * 0.001);
      drift.y = scene.fogDensity > 0.02 ? 0 : state.current.mist;
      m.setVector2(
        "extent",
        extent.set(engine.getRenderWidth(), engine.getRenderHeight()),
      )
        .setVector2("drift", drift)
        .setColor3("hue", scene.fogColor);
    });
    for (let i = 0; i < 6; i++) {
      const layer = MeshBuilder.CreateGround(
        "vapour",
        { width: 3600, height: 3600 },
        scene,
      );
      layer.material = m;
      layer.position.y = 55 + i * 6;
      layer.isPickable = false;
    }
  }
  state.setTimeOfDay(state.time);
  return { sun, shadow, phone };
}
