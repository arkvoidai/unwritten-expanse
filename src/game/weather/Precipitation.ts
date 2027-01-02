import {
  Texture,
  Scene,
  Mesh,
  ShaderMaterial,
  Vector4,
  Vector3,
  VertexData,
} from "../engine";
import { random } from "../../sim/relief";
import type { Heightfield } from "../../sim/height";
import { dry, Water } from "../../sim/water";
import { landing } from "../lighting/LightManager";
import { type WeatherState } from "./Director";
// Stable ground anchors slide between grid cells outside the visible radius.
// The falling streak and its impact share a cycle, including the wind offset.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 worldView,projection;
uniform vec4 climate,windRain,eyeRain;
varying vec4 drop;
void main(){
 vec3 p=position;
 float seed=color.x,layer=color.y,snow=climate.z;
 float span=layer>1.5?3.75:12.;
 float t=fract(seed+climate.x*mix(1.25,.21,snow)*(1.+color.z*.25));
 float phase=min(1.,t/.92);
 float height=(1.-phase)*span;
 float hit=step(.92,t);
 float edge=length(p.xz-eyeRain.xz);
 float alpha=climate.y*color.w*(1.-smoothstep(.74,1.,edge/(layer==0.?7.:19.)));
 float cover=1.-eyeRain.w*(1.-smoothstep(3.,10.,edge));
 alpha*=cover;
 if(layer>1.5)alpha=color.w*climate.w*(1.-snow)*(1.-smoothstep(14.,24.,edge));
 if(layer<1.5 && p.y<eyeRain.y-6.){p.y=eyeRain.y-6.;alpha*=1.-hit;}
 if(t<.92){
 p.y+=height;
 p.xz-=height*windRain.xy*mix(.078,.16,snow);
 p.xz+=snow*vec2(sin(climate.x*1.8+seed*19.),cos(climate.x*2.3+seed*23.))*.36;
 }else{
 float age=(t-.92)*12.5;
 p.y+=.04+.085*sin(age*3.14159);alpha*=(1.-age)*(1.-snow);
 }
 if(abs(p.x)<6.6 && abs(p.z+271.)<6.5 && p.y<157.25)alpha=0.;
 vec4 viewP=worldView*vec4(p,1.);
 float depth=viewP.z;
 alpha*=smoothstep(.32,1.5,depth);
 if(layer<1.5)alpha*=1.-smoothstep(.23+.85*climate.y,.29+.85*climate.y,seed);
 if(alpha<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 tangent=(worldView*vec4(-windRain.x*.078,1.,-windRain.y*.078,0.)).xy;
 tangent=normalize(tangent+vec2(0.,.0001));
 vec2 normal=vec2(tangent.y,-tangent.x);
 float width=max(.006,depth*windRain.z);
 float size=mix(.075,.26,climate.y)*(.55+color.z*.6);
 vec2 stretch=normal*uv.x*width+tangent*uv.y*size;
 stretch=mix(stretch,uv*max(width*1.9,.018+color.z*.022),snow);
 viewP.xy+=mix(stretch,uv*vec2(.065,.025),hit);
 drop=vec4(uv,alpha*mix(layer==0.?.47:.29,.85,snow),hit>0.?2.:step(.5,snow));
 gl_Position=projection*viewP;
}`;
const fragmentSource = `
precision highp float;
varying vec4 drop;
uniform vec3 skyRain;
#ifdef CUSTOM_WEATHER
uniform sampler2D shapes;
#endif
void main(){
 float soft=1.-smoothstep(.06,1.,dot(drop.xy,drop.xy));
 // The three atlas columns are rain, snow and impact.
 #ifdef CUSTOM_WEATHER
 soft*=texture2D(shapes,vec2((floor(drop.w)+.5+.48*drop.x)/3.,.5+.48*drop.y)).a;
 #else
 if(drop.w==1.){
 float arm=cos(6.*atan(drop.y,drop.x+.00001));
 soft*=1.-smoothstep(.32,.94,length(drop.xy)-arm*.17);
 }
 #endif
 gl_FragColor=vec4(skyRain,soft*drop.z);
}`;
export class Precipitation {
  readonly mesh: Mesh;
  readonly mat: ShaderMaterial;
  readonly cap: number;
  private pos: Float32Array;
  private seeds: Float32Array;
  private sample = dry();
  private climate = new Vector4();
  private wind = new Vector4();
  private eye = new Vector4();
  private tint = new Vector3();
  private cx = Infinity;
  private cz = Infinity;
  private level = -1;
  count = 0;
  constructor(
    readonly scene: Scene,
    readonly h: Heightfield,
    readonly water: Water,
  ) {
    const rng = random(716),
      mesh = (this.mesh = new Mesh("Rain and snow", scene));
    const cap = (this.cap = scene.metadata.mist.desktop
      ? 2400
      : scene.metadata.device.tier === "low"
        ? 768
        : 1280);
    const positions = (this.pos = new Float32Array(cap * 12)),
      colors = (this.seeds = new Float32Array(cap * 16)),
      uvs: number[] = [],
      indices: number[] = [];
    for (let i = 0; i < cap; i++) {
      const seed = rng(),
        layer = i % 24 === 0 ? 2 : i % 3 === 0 ? 0 : 1,
        variation = rng();
      for (let j = 0; j < 4; j++) {
        colors.set([seed, layer, variation, 1], i * 16 + j * 4);
        uvs.push(j === 0 || j === 3 ? -1 : 1, j < 2 ? -1 : 1);
      }
      const a = i * 4;
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    Object.assign(new VertexData(), {
      positions,
      colors,
      indices,
      uvs,
    }).applyToMesh(mesh, true);
    const path = "./assets/weather/shapes.png",
      custom = __ASSETS__.includes(path);
    const mat = (this.mat = new ShaderMaterial(
      "Precipitation",
      scene,
      { vertexSource, fragmentSource },
      {
        samplers: custom ? ["shapes"] : [],
        defines: custom ? ["#define CUSTOM_WEATHER"] : [],
        attributes: ["position", "color", "uv"],
        uniforms: [
          "worldView",
          "projection",
          "climate",
          "windRain",
          "eyeRain",
          "skyRain",
        ],
        needAlphaBlending: true,
      },
    ));
    if (custom)
      mat.setTexture("shapes", new Texture(path, scene, false, false));
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    mesh.material = mat;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.isPickable = false;
    mesh.subMeshes[0].setBoundingInfo(mesh.getBoundingInfo());
    mesh.setEnabled(false);
  }
  update(s: WeatherState, seconds: number, cover: number, under: boolean) {
    const scene = this.scene,
      c = scene.activeCamera!.position;
    const count =
      scene.metadata.device.adapt.group >= 2 ? this.cap / 2 : this.cap;
    this.count =
      under || Math.max(s.intensity, s.puddleLevel) < 0.004 ? 0 : count;
    this.mesh.setEnabled(this.count > 0);
    if (!this.count) return;
    this.mesh.subMeshes[0].indexCount = count * 6;
    const cx = Math.round(c.x),
      cz = Math.round(c.z),
      level = Math.round(this.water.rise * 30);
    if (cx !== this.cx || cz !== this.cz || level !== this.level) {
      const changed = level !== this.level;
      this.cx = cx;
      this.cz = cz;
      this.level = level;
      for (let i = 0; i < this.cap; i++) {
        const layer = this.seeds[i * 16 + 1],
          u = this.seeds[i * 16],
          v = this.seeds[i * 16 + 2];
        const span = layer === 0 ? 16 : 42;
        const x =
          layer === 2 ? (u - 0.5) * 12 : span * (u + Math.round(cx / span - u));
        const z =
          layer === 2 ? -264.32 : span * (v + Math.round(cz / span - v));
        if (
          this.pos[12 * i] === Math.fround(x) &&
          this.pos[12 * i + 2] === Math.fround(z) &&
          !changed
        )
          continue;
        const w = this.water.sample(x, z, this.sample);
        const y =
          layer === 2
            ? 152.77
            : Math.max(this.h.at(x, z), landing(x, z), w.surfaceY);
        for (let j = i * 12; j < i * 12 + 12; j += 3) {
          this.pos[j] = x;
          this.pos[j + 1] = y + 0.025;
          this.pos[j + 2] = z;
        }
      }
      this.mesh.updateVerticesData("position", this.pos);
    }
    const f = scene.fogColor;
    this.mat
      .setVector4(
        "climate",
        this.climate.set(seconds, s.intensity, s.snowFraction, s.puddleLevel),
      )
      .setVector4(
        "windRain",
        this.wind.set(
          s.windX,
          s.windZ,
          1.05 / scene.getEngine().getRenderHeight(),
          0,
        ),
      )
      .setVector4("eyeRain", this.eye.set(c.x, c.y, c.z, cover))
      .setVector3(
        "skyRain",
        this.tint.set((f.r + 0.07) ** 2, (f.g + 0.08) ** 2, (f.b + 0.1) ** 2),
      );
  }
}
