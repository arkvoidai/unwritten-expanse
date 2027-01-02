import { local } from "../lighting/Lighting";
import { Color3, Scene, Texture, Vector2, Vector3,Vector4 } from "../engine";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import { cost, fit, Grade, Surface, surfaces } from "./registry";
import { memory } from "../debug/memory";
import type { AtmosphereState } from "../world/atmosphere/AtmosphereState";

export const surfaceURL = (file: string) =>
  "./world/" + file + "?v=" + __WORLD__ +
  (new URLSearchParams(location.search).has("recover") ? "&fresh=1" : "");
class Library {
  grade: Grade;
  bytes: number;
  weather = new Vector2();
  wetFlow=new Vector4()
  light = new Vector3();
  maps: Texture[] = [];
  constructor(
    readonly scene: Scene,
    state: AtmosphereState,
  ) {
    const device = scene.metadata.device;
    const tier = device.tier === "ultra" ? "high" : device.tier;
    const phone =
      matchMedia("(pointer:coarse)").matches ||
      /Android|iPhone|iPad/i.test(navigator.userAgent);
    const ram = Number(Reflect.get(navigator, "deviceMemory")) || 4;
    const limit = (phone ? 160 : ram < 4 ? 240 : 384) * 1024 ** 2;
    // Reserve yet-to-load world maps, cascades, water and a transient decode buffer.
    const reserved =
      (
        { low: 104, medium: 141, high: 188, ultra: 286 } as Record<
          string,
          number
        >
      )[device.tier] *
      1024 ** 2;
    const capacity = limit - Math.max(memory(scene).textures, reserved);
    this.grade = fit(phone && tier === "high" ? "medium" : tier, capacity);
    this.bytes = cost(this.grade);
    state.subscribe((s) => {
      this.wetFlow.set(state.weather.snowLine,state.weather.puddle,state.weather.rain,this.scene.metadata.mist.time);
      this.weather.set(state.weather.wetness, state.weather.snow);
      this.light.set(s.sr * s.flux, s.sg * s.flux, s.sb * s.flux);
    });
  }
  async load(): Promise<void> {
    const scene = this.scene,
      caps = scene.getEngine().getCaps();
    const width = surfaces.limestone.tiers[this.grade].size;
    function read(file: string) {
      return new Promise<Texture>((resolve, reject) => {
        const t = new Texture(
          surfaceURL(file),
          scene,
          false,
          false,
          Texture.TRILINEAR_SAMPLINGMODE,
          () => {
            clearTimeout(timer);
            resolve(t);
          },
          () => {
            clearTimeout(timer);
            t.dispose();
            reject(Error(file));
          },
        );
        t.anisotropicFilteringLevel = Math.max(
          1,
          Math.min(4, caps.maxAnisotropy),
        );
        const timer = setTimeout(
          () => {
            t.dispose();
            reject(Error(file));
          },
          file.endsWith("ktx2") ? 3500 : 12000,
        );
      });
    }
    const colour = async () => {
      if (
        __BASIS__ &&
        (caps.astc || caps.etc2) &&
        typeof Worker !== "undefined"
      ) {
        try {
          const { configureKTX } = await import("../assets/transcoder");
          configureKTX();
          return await read("colour" + width + ".ktx2");
        } catch {
          /* WebP is always baked alongside the compressed atlas. */
        }
      }
      return read("colour" + width + ".webp");
    };
    const results = await Promise.allSettled([
      colour(),
      read("relief" + width + ".webp"),
      ...(this.grade === "low" ? [] : [read("orm" + width + ".webp")]),
    ]);
    const failure = results.find((r) => r.status === "rejected");
    if (failure) {
      for (const r of results) if (r.status === "fulfilled") r.value.dispose();
      if (this.grade === "low") throw failure.reason;
      this.grade = this.grade === "high" ? "medium" : "low";
      this.bytes = cost(this.grade);
      return this.load();
    }
    this.maps = results.flatMap((r) =>
      r.status === "fulfilled" ? [r.value] : [],
    );
  }
}
export async function initSurfaces(scene: Scene, state: AtmosphereState) {
  const lib = (scene.metadata.library = new Library(scene, state));
  await lib.load();
}
// Linear-space Cook-Torrance dielectric/metal reflection, composited before
// the common fog include. Babylon supplies the diffuse lighting and CSM.
const reflection = `
vec3 reachReflect(vec3 N,vec3 V,vec3 rgb,float rough,float metal,float visibility){
 vec3 L=reachSun;
 float nl=max(0.,dot(N,L)),nv=max(.04,dot(N,V));
 vec3 H=normalize(V+L+vec3(.00001));
 float nh=max(0.,dot(N,H)),vh=clamp(dot(V,H),0.,1.);
 float aa=pow(rough,4.);
 float denom=nh*nh*(aa-1.)+1.;
 float D=aa/(3.14159*denom*denom);
 float k=(rough+1.)*(rough+1.)*.125;
 float G=nv*nl/(mix(nv,1.,k)*mix(nl,1.,k));
 vec3 F0=mix(vec3(.04),rgb*rgb,metal);
 vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
 return F*D*G*reachFlux*visibility/(4.*nv);
}`;
export function bind(m: CustomMaterial, extra = "", after = "") {
  const scene = m.getScene(),
    lib: Library = scene.metadata.library;
  const high = lib.grade === "high",
    low = lib.grade === "low";
  const useORM = !low && (high || m.name !== "living foliage");
  const pad = (3 / (high ? 512 : 256)).toFixed(7);
  m.specularColor = Color3.Black();
  m.AddUniform("mapOrigin", "vec3", scene.activeCamera!.position)
    .AddUniform("reachSun", "vec3", scene.metadata.horizonSun)
    .AddUniform("reachFlux", "vec3", lib.light)
    .AddUniform("weatherWS", "vec2", lib.weather).AddUniform("wetFlow","vec4",lib.wetFlow)
    .AddUniform("huesMap", "sampler2D", lib.maps[0])
    .AddUniform("fineMap", "sampler2D", lib.maps[1]);
  if (useORM) m.AddUniform("ormMap", "sampler2D", lib.maps[2]);
  m.Fragment_Definitions(
    extra +
      `
 vec2 sheet(vec2 uv,float id){
 return .25*(vec2(mod(id,4.),floor(id*.25))+${pad}+(1.-2.*${pad})*fract(uv));
 }
 vec3 detailAt(vec2 uv,float id){
 return textureGrad(fineMap,sheet(uv,id),dFdx(uv)*.245,dFdy(uv)*.245).rgb;
 }
 vec3 hueAt(vec2 uv,float id){
 return textureGrad(huesMap,sheet(uv,id),dFdx(uv)*.245,dFdy(uv)*.245).rgb;
 }
 vec3 ormAt(vec2 uv,float id){
 return ${!useORM ? "vec3(1.,.82,0.)" : "textureGrad(ormMap,sheet(uv,id),dFdx(uv)*.245,dFdy(uv)*.245).rgb"};
 }
 vec2 projectRock(vec3 P,vec3 N){
 vec3 a=abs(N);
 return a.y>max(a.x,a.z)?P.xz:(a.x>a.z?P.zy:P.xy);
 }
 vec2 warpUV(vec2 uv){
 vec2 p=uv*.31,i=floor(p),t=fract(p);
 t=t*t*(3.-2.*t);
 vec2 h00=fract((i.xy+i.yx*5.73)*vec2(.837,.619));
 vec2 a=h00+t.x*(fract(h00+vec2(.837,.619*5.73))-h00);
 vec2 h01=fract(h00+vec2(.837*5.73,.619));
 vec2 b=mix(h01,fract(h01+vec2(.837,.619*5.73)),t.x);
 return uv+.52*mix(a,b,t.y)+.065*sin(uv.yx*.71+sin(uv*.42))+.041*sin(uv*1.69);
 }
 vec2 carve(vec2 uv,float id,vec3 N,vec3 V,float d,float strength){
 ${
   high
     ? `float fade=(1.-smoothstep(3.,10.,d))*smoothstep(.22,.55,dot(N,V));
 if(fade>0.){
 vec2 stepUV=projectRock(V,N)*strength*fade/(8.*max(.35,dot(N,V)));
 vec2 dx=dFdx(uv)*.245,dy=dFdy(uv)*.245;
 float prev=1.;
 for(int j=0;j<=8;j++){
 float delta=1.-textureGrad(fineMap,sheet(uv,id),dx,dy).b-float(j)*.125;
 if(delta<=0.){uv+=stepUV*(-delta/max(.0001,prev-delta));break;}
 prev=delta;uv-=stepUV;
 }
 }`
     : ""
 }
 return uv;
 }
 vec3 bumpWS(vec3 N,vec2 slopes){
 vec3 a=abs(N);
 vec3 delta=a.y>max(a.x,a.z)?vec3(slopes.x,0.,slopes.y):(a.x>a.z?vec3(0.,slopes.y,slopes.x):vec3(slopes,0.));
 return normalize(N+delta-N*dot(N,delta));
 }
 // Sub-texel pits and fibres stay anchored to the surface. Filter away
 // frequencies smaller than a pixel instead of sharpening distant mip levels.
 float poreWS(vec2 point){
 vec3 a=fract(vec3(point.xyx)*vec3(.1031,.103,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
 }
 float noiseWS(vec2 point){
 vec2 i=floor(point),f=fract(point);
 f=f*f*(3.-2.*f);
 return mix(mix(poreWS(i),poreWS(i+vec2(1.,0.)),f.x),mix(poreWS(i+vec2(0.,1.)),poreWS(i+1.),f.x),f.y);
 }
 void finishSurface(inout vec3 rgb,inout vec3 N,inout vec2 rm,vec2 uv,float id,vec3 pos,float damp){
 vec3 detailWS=detailAt(uv,id),ormWS=ormAt(uv,id);
 float nearWS=1.-smoothstep(7.,39.,length(pos-mapOrigin));
 float focusWS=1.-smoothstep(.001,.007,max(fwidth(uv.x),fwidth(uv.y)));
 if(focusWS>.0){
 float fibre=0.;
 float pores=noiseWS(uv*431.);
 if(id>3.5&&id<7.5){
 vec2 strand=vec2(uv.x+.009*sin(uv.y*26.+uv.x*21.)+.006*sin(uv.y*7.),uv.y);
 float groove=noiseWS(strand*vec2(94.,8.));
 float grain=noiseWS(strand*vec2(353.,31.));
 fibre=.41*(grain-.45)+.26*(groove-.4)-.28*(1.-smoothstep(.1,.27,groove));
 if(id==6.)fibre*=.34;
 }else if(id==2.||id==10.){
 fibre=-.29*(1.-smoothstep(.05,.19,detailWS.b+pores*.08))+.16*(noiseWS(uv*185.)-.5);
 }
 rgb*=1.+focusWS*((pores-.48)*.31+fibre);
 }
 float macroWS=.5+.25*sin(pos.x*.42+sin(pos.z*.32))+.25*sin(pos.y*.74+pos.z*.41);
 float wetWS=clamp(weatherWS.x*damp+.14*(1.-detailWS.b)*macroWS,0.,1.);
 float roofWS=step(abs(pos.x),6.6)*step(abs(pos.z+271.),6.5)*step(pos.y,157.1);
 wetWS*=1.-roofWS;
 float puddle=wetFlow.y*smoothstep(.965,.999,N.y)*smoothstep(.34,.72,macroWS+.19*detailWS.b)*(1.-roofWS);
 if(wetFlow.z>.01 && nearWS>.01 && abs(N.y)<.94 && roofWS<.5){
 vec3 slide=vec3(0.,-1.,0.)+N*N.y;
 vec2 flowUV=vec2(dot(pos.xz,normalize(vec2(-N.z,N.x)+.00001))*5.,pos.y*.7);
 float phase=fract(wetFlow.w*.57);
 vec2 stream=vec2(dot(slide.xz,vec2(.11,.08)),slide.y);
 float line=mix(noiseWS(flowUV-stream*phase),noiseWS(flowUV-stream*fract(phase+.5)),abs(2.*phase-1.));
 wetWS+=nearWS*wetFlow.z*.42*smoothstep(.53,.83,line);
 }
 wetWS=clamp(wetWS+puddle,0.,1.);
 float snowWS=weatherWS.y*smoothstep(wetFlow.x-60.,wetFlow.x+75.,pos.y)*(id==6.?.4:1.)*smoothstep(.24,.84,N.y)*(.65+.35*detailWS.b);
 N=bumpWS(N,(detailWS.rg-.5)*nearWS*.96);
 rgb*=mix(1.,ormWS.r,nearWS*.72)*(.94+.12*macroWS)*(1.-wetWS*.35);
 rgb=mix(rgb,vec3(.83,.86,.89),snowWS);
 rgb+=puddle*vec3(.11,.13,.15)*pow(1.-max(0.,dot(N,normalize(mapOrigin-pos))),2.);

 rm=vec2(clamp(ormWS.g-.28*puddle+.08*(macroWS-.5)-wetWS*.46+.22*snowWS,.24,.97),ormWS.b);
 }
 ${low ? "" : reflection}`,
  );
  m.Fragment_Before_Fog(
    (low
      ? ""
      : `
 vec3 reflectedWS=reachReflect(normalW,viewDirectionW,baseColor.rgb,reachRM.x,reachRM.y,clamp(aggShadow,0.,1.));
 color.rgb=sqrt(max(vec3(0.),color.rgb*color.rgb*(.96*(1.-reachRM.y))+reflectedWS));`) +
      local(m, m.name === "Hall") +
      after,
  );
  return m;
}
export function material(scene: Scene, id: Surface, rock = false) {
  const spec = surfaces[id],
    m = bind(new CustomMaterial("Reach " + id, scene));
  const lib: Library = scene.metadata.library;
  return m.Fragment_Custom_Diffuse(`
 #define REACH_RELATIVE
 vec3 posWS=vPositionW+mapOrigin;
 vec2 reachRM=vec2(.8,0.);
 float idWS=${spec.index}.;
 float distWS=length(vPositionW-vEyePosition.xyz);
 vec2 uvWS=projectRock(posWS,normalW)/${spec.metres.toFixed(3)};
 ${rock ? "uvWS=warpUV(uvWS);" : ""}
 uvWS=carve(uvWS,idWS,normalW,viewDirectionW,distWS,${spec.tiers[lib.grade].parallax.toFixed(4)});
 vec3 rockRGB=hueAt(uvWS,idWS);
 ${
   rock && lib.grade === "high"
     ? `
 vec3 w=pow(abs(normalW),vec3(5.));w/=dot(w,vec3(1.));
 vec3 trip=posWS/3.2;
 vec3 blended=hueAt(warpUV(trip.zy),idWS)*w.x+hueAt(warpUV(trip.xz),idWS)*w.y+hueAt(warpUV(trip.xy),idWS)*w.z;
 rockRGB=mix(rockRGB,blended,smoothstep(2.,8.,distWS));`
     : ""
 }
 ${
   rock
     ? `
 float layerWS=posWS.y*1.3+sin(posWS.x*.58)+.6*sin(posWS.z*.33);
 float farStone=smoothstep(16.,84.,distWS);
 vec2 flute=vec2(posWS.x+posWS.z*.74,posWS.y*.11);
 float stain=noiseWS(flute*.28+sin(flute.yx*.13)*.37);
 rockRGB=mix(rockRGB,vec3(.61,.596,.555)*(.76+.4*stain),farStone);


 rockRGB*=.97+(.06*sin(layerWS)-.084*pow(.5+.5*sin(layerWS*3.),8.))*(1.-farStone);
 float moistureWS=baseColor.g-baseColor.r;
 float mossWS=smoothstep(.53,.95,normalW.y+.19*normalW.z+moistureWS+.17*(stain-.5)+.13*sin(layerWS)*(1.-farStone))*(1.-smoothstep(435.,670.,posWS.y));
 rockRGB=mix(rockRGB,vec3(.33,.395,.196)*(.44+rockRGB.g),mossWS*.85);
 rockRGB=mix(rockRGB,vec3(.86,.88,.91),max(0.,normalW.y)*smoothstep(770.,850.,posWS.y));`
     : ""
 }
 baseColor.rgb=rockRGB*baseColor.r;
 finishSurface(baseColor.rgb,normalW,reachRM,uvWS,idWS,posWS,${spec.wet.toFixed(2)});
 `);
}
