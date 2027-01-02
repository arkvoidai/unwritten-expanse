import {fields,mistNames} from "../../atmosphere/mist/MistState"
import { MeshBuilder, Scene, ShaderMaterial, Vector3 } from "../../engine";
import type { AtmosphereState } from "./AtmosphereState";
export const skyCode = `
${fields}
uniform vec3 solar,lunar,transmission,horizon,weather,phaseLight;
uniform float clockAngle;
float hash(vec2 v){
 vec3 p=fract(vec3(v.xyx)*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float grain(vec2 v){
 vec2 a=floor(v),b=fract(v);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
float stars(vec2 p){
 vec2 id=floor(p);float m=hash(id);
 vec2 c=fract(p)-.19-.62*vec2(hash(id+11.),hash(id+23.));
 return smoothstep(.943,1.,m)*exp(-dot(c,c)*112.);
}
vec3 skyRadiance(vec3 d){float h=max(0.,d.y),mu=clamp(dot(d,solar),-1.,1.);
 float day=phaseLight.x,night=1.-day,cloud=weather.y;
 // Optical depth of an exponential atmosphere, with a curved horizon cap.
 float path=1./sqrt(h*h+.003);
 vec3 beta=vec3(.0058,.0135,.0331)*8.;
 float mie=.015*weather.x;
 vec3 loss=1.-exp(-(beta+mie)*path);
 float g=.79;
 float rayPhase=.75*(1.+mu*mu);
 float miePhase=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
 vec3 single=loss*(beta*rayPhase+mie*miePhase)/(beta+mie);
 vec3 blue=sqrt(1.-exp(-single*(1.9+phaseLight.y)*(.38+.62*transmission)));
 vec3 edge=horizon+vec3(.125,.067,.024)*pow(max(0.,dot(d.xz,solar.xz)*day),6.);
 vec3 sky=mix(edge,mix(vec3(.017,.033,.078),blue,day),1.-exp(-h*5.));
 sky+=vec3(.15,.042,.07)*smoothstep(0.,.06,h)*phaseLight.z*exp(-121.*(h-.07)*(h-.07));
 sky=mix(sky,horizon*.87,cloud*.82*smoothstep(0.,.12,h));
 float radius=length(d-solar);
 float disc=1.-smoothstep(.017,.020,radius);
 sky*=1.-.13*smoothstep(.0,.15,h)*exp(-radius*3.);sky+=(1.-cloud)*smoothstep(-.04,.02,solar.y)*(vec3(1.,.94,.8)*disc+transmission*(.091*exp(-radius*32.)+.042*exp(-radius*6.)));
 if(night>.001&&h>0.){
 vec3 q=d;
 q.xz=mat2(cos(clockAngle),-sin(clockAngle),sin(clockAngle),cos(clockAngle))*q.xz;
 vec2 sphere=vec2(atan(q.x,q.z),asin(clamp(q.y,-1.,1.)));
 float band=dot(q,normalize(vec3(.5,-.46,.76)));
 float galaxy=exp(-abs(band)*9.)*(.02+.075*grain(sphere*13.)+.036*grain(sphere*70.));
 float star=stars(sphere*84.)*.85+stars(sphere*148.)*.46;
 vec3 beyond=vec3(.83,.89,1.)*(galaxy+star);
 vec3 right=normalize(cross(lunar,vec3(0,1,0)));
 vec2 uv=vec2(dot(d,right),dot(d,cross(right,lunar)))/.029;
 float rr=dot(uv,uv);
 if(dot(d,lunar)>0.&&rr<1.){
 vec3 n=vec3(uv,sqrt(1.-rr));
 float shade=smoothstep(-.03,.14,dot(n,vec3(sin(weather.z),0.,cos(weather.z))));
 float stone=.58+.31*grain(uv*4.)+.11*grain(uv*36.);
 float crater=length(fract(uv*4.)-.5);
 stone-=.13*(1.-smoothstep(.12,.18,crater))*hash(floor(uv*4.));
 beyond=mix(-sky*.53,vec3(.91,.93,.93)*stone,shade);
 }
 sky+=(beyond+.105*exp(-length(d-lunar)*12.))*night*(1.-cloud)*smoothstep(.0,.15,h);
 }

if(d.y>.004 && vapour.w>.001){
 vec2 base=skyEye.xz+d.xz*max(80.,1250.-skyEye.y)/max(.025,d.y);
 vec2 cu=(base-vapour.xy)/2400.;
 float mass=texture2D(airAtlas,cu).b;
 float front=.5+.26*sin(dot(base,vec2(.0019,.0011))-weatherCell.x*.0009)+.22*sin(dot(base,vec2(-.0012,.0026))-weatherCell.x*.0006);
 float shape=smoothstep(.59,.74,mass+vapour.w*.36+weatherCell.y*(.24*front+.085));
 float lit=clamp(.52+4.*(mass-texture2D(airAtlas,cu+solar.xz*.026).b),.05,1.);
 float rim=pow(max(0.,mu),9.)*(1.-shape);
 vec3 cloudTint=horizon*mix(.73,1.12,lit)*(1.-.29*weatherCell.y*front)+transmission*(rim*.22+phaseLight.z*.09);
 float cirrus=0.;
 if(sunMist.w>.5){
 vec2 upper=(base-vapour.xy*1.8)*vec2(.00021,.00135);
 cirrus=.23*smoothstep(.56,.76,texture2D(airAtlas,upper).b);
 }
 sky=mix(sky,cloudTint,min(.94,shape*.87+cirrus)*smoothstep(.02,.16,d.y)*smoothstep(.0,.16,vapour.w));
 }
return sky;
}`;
const fragmentSource = `precision highp float;
varying vec3 ray;
${skyCode}
void main(){gl_FragColor=vec4(pow(max(skyRadiance(normalize(ray)),vec3(0.)),vec3(2.2)),1.);}`;
export function dome(scene: Scene, state: AtmosphereState) {
  const sky = MeshBuilder.CreateSphere(
    "sky",
    { diameter: 105000, segments: 24 },
    scene,
  );
  sky.infiniteDistance = true;
  sky.isPickable = false;
  const material = new ShaderMaterial(
    "scattering",
    scene,
    {
      vertexSource: `precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 ray;
 void main(){ray=position;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource,
    },
    {
      attributes: ["position"],samplers:["airAtlas"],
      uniforms: [...mistNames,
        "worldViewProjection",
        "solar",
        "lunar",
        "transmission",
        "horizon",
        "weather",
        "phaseLight",
        "clockAngle",
      ],
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  sky.material = material;
  bindSky(material, state);
}
export function bindSky(material: ShaderMaterial, state: AtmosphereState) {
  material.getScene().metadata.mist.bind(material);
  const sun = new Vector3(),
    moon = new Vector3(),
    light = new Vector3(),
    edge = new Vector3(),
    weather = new Vector3(),
    phase = new Vector3();
  state.subscribe((s) => {
    material
      .setVector3("solar", sun.set(s.sx, s.sy, s.sz))
      .setVector3("lunar", moon.set(s.mx, s.my, s.mz))
      .setVector3("transmission", light.set(s.sr, s.sg, s.sb))
      .setVector3("horizon", edge.set(s.hr, s.hg, s.hb))
      .setVector3("weather", weather.set(s.haze, s.cloud, s.phase))
      .setVector3("phaseLight", phase.set(s.light, s.daylight, s.twilight))
      .setFloat("clockAngle", (state.time * Math.PI) / 12);
  });
}
