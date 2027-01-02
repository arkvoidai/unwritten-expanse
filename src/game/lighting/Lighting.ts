import { webKit } from "../config/quality";
import { RawTexture, Scene, Texture, Vector4 } from "../engine";
import type { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import type { AtmosphereState } from "../world/atmosphere/AtmosphereState";
import { LightManager, flame, interior } from "./LightManager";
import bake from "./bake.json";

export class Lighting {
  manager: LightManager;
  values: Vector4[] = [];
  cones: Vector4[] = [];
  sky = new Vector4();
  probes: RawTexture;
  cookies: Texture;
  environment: RawTexture;
  active = 0;
  ms = 0;
  constructor(scene: Scene, state: AtmosphereState) {
    const cap =
      matchMedia("(pointer:coarse)").matches ||
      /Android|iPhone|iPad/.test(navigator.userAgent)
        ? 4
        : scene.metadata.device.config.lights;
    this.manager = new LightManager(cap);
    for (let i = 0; i < cap; i++) {
      this.values.push(new Vector4());
      this.cones.push(new Vector4());
    }
    const texture = (bytes: Uint8Array, w: number, h: number) => {
      const t = RawTexture.CreateRGBATexture(
        bytes,
        w,
        h,
        scene,
        false,
        false,
        Texture.BILINEAR_SAMPLINGMODE,
      );
      t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
      return t;
    };
    this.probes = texture(new Uint8Array(bake.probes), 5, 18);
    const override = "./assets/lighting/cookies.png";
    this.cookies = __ASSETS__.includes(override)
      ? new Texture(override, scene, true, false)
      : texture(new Uint8Array(bake.cookies), 32, 32);
    // Two diffuse prefiltered cubes packed as six axial lobes per row.
    const faces = new Uint8Array(48);
    this.environment = texture(faces, 6, 2);
    let refresh = 0;
    scene.onBeforeRenderObservable.add(() =>
      this.advance(scene.getEngine().getDeltaTime() / 1000),
    );
    this.advance = (seconds: number) => {
      const start = performance.now(),
        c = scene.activeCamera!,
        { x, y, z } = c.position,
        s = state.current;
      const dt = Math.max(0.001, Math.min(0.1, seconds));
      this.sky.x = 1 - s.light;
      this.sky.y +=
        (interior(x, y, z) - this.sky.y) * (1 - Math.exp(-2.3 * dt));
      this.sky.z += dt;
      this.sky.w = s.twilight;
      if ((refresh -= dt) <= 0) {
        refresh = 0.5;
        for (let i = 0; i < 12; i++) {
          const face = i % 6,
            inside = i >= 6;
          const gain = face === 2 ? 1 : face === 3 ? 0.22 : 0.66;
          const warm = inside
            ? (0.16 + 0.36 * this.sky.x) * (face < 2 ? 1 : 0.46)
            : 0;
          const cool = inside ? (face === 4 ? 0.48 : 0.12) : 1;
          for (let j = 0; j < 3; j++)
            faces[4 * i + j] = Math.min(
              255,
              255 *
                gain *
                ([s.ar, s.ag, s.ab][j] * cool + warm * [1, 0.66, 0.37][j]),
            );
          faces[4 * i + 3] = 255;
        }
        this.environment.update(faces);
      }
      this.manager.update(
        dt,
        x,
        y,
        z,
        (c as import("@babylonjs/core").FreeCamera).rotation.y,
      );
      this.active = 0;
      for (let i = 0; i < cap; i++) {
        const slot = this.manager.slots[i],
          l = slot.light,
          v = this.values[i];
        if (!l) {
          v.w = 0;
          continue;
        }
        this.active++;
        const f = flame(l, this.sky.z),
          a = slot.gain;
        const daylight = l.category === "lantern" ? this.sky.x : 1;
        v.set(
          l.x,
          l.y + (f - 1) * 0.32,
          l.z,
          l.power * daylight * f * a * a * (3 - 2 * a),
        );
        if (l.cone) this.cones[i].set(...l.cone);
        else this.cones[i].set(0, 0, 0, -2);
      }
      this.ms = performance.now() - start;
    };
  }
  advance: (seconds: number) => void;
}

export function local(m: CustomMaterial, detail = false) {
  const lights: Lighting = m.getScene().metadata.local;
  if (!lights) return "";
  const mist=m.getScene().metadata.mist
  if(mist)m.AddUniform("airAtlas","sampler2D",mist.atlas).AddUniform("vapour","vec4",mist.vapour).AddUniform("sunMist","vec4",mist.sunMist).AddUniform("plume","vec4",mist.plume)
  m.AddUniform("lamplight", "vec4", lights.sky);
  let code = mist?"\n#define REACH_MIST\n":"";
  lights.values.forEach((v, i) => {
    m.AddUniform("lamp" + i, "vec4", v).AddUniform(
      "cone" + i,
      "vec4",
      lights.cones[i],
    );
    code += `
 if(lamp${i}.w>.001){
 vec3 toLamp=lamp${i}.xyz-lp;
 float r2=dot(toLamp,toLamp);
 if(r2<49.){
 vec3 L=toLamp*inversesqrt(.001+r2);
 float atten=1.-r2/49.;
 float cone=smoothstep(cone${i}.w,cone${i}.w+.18,dot(-L,cone${i}.xyz));
 float door=1.-smoothstep(1.15,1.7,abs(lp.x));
 float crossWall=step(0.,-(lp.z+266.)*(lamp${i}.z+266.));
 fire+=lamp${i}.w*atten*atten*cone*(.18+.82*max(0.,dot(normalW,L)))/(1.+r2)*mix(1.,door,crossWall);
 }}`;
  });
  // WebKit software GL blackens fragments on both skinned and static
  // receivers when the probe textures are sampled. Keep the projected
  // light pattern and smooth zone exposure without any extra samplers.
  const simple = detail && webKit(navigator.userAgent);
  if (detail && !simple)
    m.AddUniform("irradianceGrid", "sampler2D", lights.probes)
      .AddUniform("cookie", "sampler2D", lights.cookies)
      .AddUniform("envFaces", "sampler2D", lights.environment);
  return `
 #define REACH_HALL
 vec3 lp=vPositionW+mapOrigin;
 float room=smoothstep(0.,1.4,min(5.6-abs(lp.x),min(5.7-abs(lp.z+271.),2.7-abs(lp.y-154.72))));
 float fire=0.;
 if(dot(vPositionW,vPositionW)<1600.){
 ${code}
 }
 vec3 lambert=baseColor.rgb;
 color.rgb*=1.-room*.79;
 ${
   simple
     ? `
 color.rgb+=room*lambert*vec3(.105,.084,.061);
 vec2 opening=vec2((abs(lp.x)-1.5)/3.4,(lp.z+274.)/6.);
 vec2 bars=abs(fract(opening*4.)-.5);
 float pane=smoothstep(0.,.1,min(min(opening.x,1.-opening.x),min(opening.y,1.-opening.y)));
 float gridLight=1.-smoothstep(.36,.49,max(bars.x,bars.y));
 color.rgb+=room*max(normalW.y,0.)*pane*(.22+.78*gridLight)*mix(vec3(.32,.31,.255),vec3(.058,.108,.176),lamplight.x);
 `
     : detail
       ? `
 vec3 grid=clamp((lp-vec3(-4.4,153.02,-275.4))/vec3(2.2,1.7,2.2),vec3(0.),vec3(4.,2.,5.));
 vec2 st=(grid.xy+vec2(.5,.5+3.*floor(grid.z)))/vec2(5.,18.);
 vec4 sh=mix(texture2D(irradianceGrid,st),texture2D(irradianceGrid,st+vec2(0.,1./6.)),fract(grid.z));
 float bounce=max(.03,sh.r+dot(normalW,sh.gba*2.-1.));
 float porch=(1.-smoothstep(5.,6.,abs(lp.x)))*(1.-smoothstep(5.,7.,abs(lp.z+271.)));
 color.rgb+=lambert*porch*bounce*mix(vec3(.46,.44,.4),vec3(.23,.18,.15),lamplight.x);
 vec2 windowUV=vec2((abs(lp.x)-1.5)/3.4,(lp.z+274.)/6.);
 float panel=smoothstep(0.,.1,min(min(windowUV.x,1.-windowUV.x),min(windowUV.y,1.-windowUV.y)));
 float lattice=texture2D(cookie,clamp(windowUV,0.,1.)).r;
 color.rgb+=room*max(normalW.y,0.)*panel*(.22+.78*lattice)*mix(vec3(.32,.31,.255),vec3(.058,.108,.176),lamplight.x);
 vec3 R=reflect(-viewDirectionW,normalW);
 vec3 idx=(vec3(.5,2.5,4.5)+step(vec3(0.),-R))/6.;
 float row=.25+.5*room;
 vec3 env=R.x*R.x*texture2D(envFaces,vec2(idx.x,row)).rgb+R.y*R.y*texture2D(envFaces,vec2(idx.y,row)).rgb+R.z*R.z*texture2D(envFaces,vec2(idx.z,row)).rgb;
 color.rgb+=env*(.04+.13*pow(1.-clamp(dot(normalW,viewDirectionW),0.,1.),4.));
 `
       : ""
 }
 color.rgb+=lambert*vec3(1.,.676,.365)*fire/(1.+.38*fire);
 color.rgb*=1.+room*lamplight.y*.32;
 `;
}
