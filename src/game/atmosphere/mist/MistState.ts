import {
  RawTexture,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  Scene,
  ShaderMaterial,
  ShadowGenerator,
} from "../../engine";
import type { AtmosphereState } from "../../world/atmosphere/AtmosphereState";
import { budget, cover, project } from "./model";
declare const __AIR__: string;
export const mistNames = ["vapour", "sunMist", "plume", "skyEye","weatherCell"];
export const fields = `
#define REACH_MIST
uniform sampler2D airAtlas;
uniform vec4 vapour;
uniform vec4 sunMist;
uniform vec4 plume;
uniform vec3 skyEye;
uniform vec2 weatherCell;
`;
export class MistState {
  density = 1;
  coverage: number | null = null;
  paused = false;
  enabled = true;
  time = 0;
  live = 0;
  drop = 0;
  shafts = 0;
  radial = 0;
  disk = project(0, 0, -1);
  readonly cell=new Vector2();
  readonly vapour = new Vector4();
  readonly sunMist = new Vector4();
  readonly plume = new Vector4(0, -999, 0, 0);
  readonly atlas: RawTexture;
  readonly desktop: boolean;
  settings = budget(false, true, 0);
  loss = -1;
  constructor(
    readonly scene: Scene,
    readonly atmosphere: AtmosphereState,
    readonly shadow: ShadowGenerator,
  ) {
    this.desktop =
      ["high", "ultra"].includes(scene.metadata.device.tier) &&
      !matchMedia("(pointer:coarse)").matches &&
      !/Android|iPhone|iPad/i.test(navigator.userAgent);
    const bytes = atob(__AIR__),
      rgba = new Uint8Array(256 * 256 * 4);
    if (bytes.length === rgba.length) {
      for (let i = 0; i < rgba.length; i++) rgba[i] = bytes.charCodeAt(i);
    } else
      for (let i = 0; i < 65536; i++) {
        rgba[4 * i] = bytes.charCodeAt(i);
        rgba[4 * i + 1] = bytes.charCodeAt(i + 65536);
        rgba[4 * i + 2] =
          bytes.charCodeAt(i + 131072) + (i ? rgba[i * 4 - 2] : 0);
        rgba[4 * i + 3] = bytes.charCodeAt(
          196608 + (i & 31) + ((i >> 8) & 31) * 32,
        );
      }
    this.atlas = RawTexture.CreateRGBATexture(
      rgba,
      256,
      256,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    this.atlas.wrapU = this.atlas.wrapV = Texture.WRAP_ADDRESSMODE;
    scene.onBeforeRenderObservable.add(() => this.update());
  }
  update() {
    const scene = this.scene,
      s = this.atmosphere.current,
      c = scene.activeCamera!,
      q = scene.metadata.device;
    if (this.loss !== q.adapt.postLoss) {
      this.loss = q.adapt.postLoss;
      this.settings = budget(this.desktop, q.tier === "low", this.loss);
    }
    const dt = this.paused
      ? 0
      : Math.min(0.08, scene.getEngine().getDeltaTime() * 0.001);
    this.time += dt;
    const outside =
      this.enabled && scene.fogDensity < 0.02
        ? 1 - (scene.metadata.local?.sky.y ?? 0)
        : 0;
    const amount = Math.min(2, this.density * s.mist * outside);
    this.vapour.set(
      this.vapour.x + s.windX * dt * 1.5,
      this.vapour.y + s.windZ * dt * 1.5,
      amount,
      this.enabled ? (this.coverage ?? cover(s.cloud)) : 0,
    );
    this.cell.set(this.atmosphere.weather.cellPhase,this.atmosphere.weather.regionalCloud);
    this.sunMist.set(s.sx, s.sy, s.sz, +this.settings.detail);
    this.plume.w = outside * this.density;
    const d = Math.hypot(
      c.position.x - this.plume.x,
      c.position.y - this.plume.y,
      c.position.z - this.plume.z,
    );
    this.drop = this.settings.droplets ? outside * Math.max(0, 1 - d / 24) : 0;
    const v = Vector3.TransformNormal(
        new Vector3(s.sx, s.sy, s.sz),
        c.getViewMatrix(),
      ),
      p = c.getProjectionMatrix().m;
    this.disk = project(v.x * p[0], v.y * p[5], v.z);
    this.shafts =
      amount *
      s.flux *
      Math.min(1, Math.max(0, (0.5 - s.sy) * 3 + Math.max(0, s.haze - 1.3)));
    const { u, v: y, visible } = this.disk;
    this.radial = visible
      ? this.shafts * Math.min(1, 12 * Math.min(u, y, 1 - u, 1 - y))
      : 0;
  }
  bind(m: ShaderMaterial) {
    m.setTexture("airAtlas", this.atlas)
      .setVector4("vapour", this.vapour)
      .setVector4("sunMist", this.sunMist)
      .setVector4("plume", this.plume)
      .setVector2("weatherCell",this.cell).setVector3("skyEye", this.scene.activeCamera!.position);
  }
}
