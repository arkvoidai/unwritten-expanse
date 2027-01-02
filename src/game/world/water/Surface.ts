import {fields,mistNames} from "../../atmosphere/mist/MistState"
import {
  Mesh,
  RawTexture,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  VertexData,
} from "../../engine";
import { Water } from "../../../sim/water";
import { Heightfield, noise } from "../../../sim/height";
import { air } from "../atmosphere/Aerial";
import { bindSky, skyCode } from "../atmosphere/Dome";
import { AtmosphereState } from "../atmosphere/AtmosphereState";
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;uniform vec2 flood;
varying vec3 vPositionW;
varying vec2 stream;
void main(){vPositionW=position;vPositionW.y+=flood.x;stream=uv;gl_Position=worldViewProjection*vec4(vPositionW,1.);}`;
const fragmentSource = `
precision highp float;
varying vec3 vPositionW;
varying vec2 stream;
uniform vec4 vEyePosition,vFogInfos;
uniform vec3 vFogColor,impact;
uniform vec2 wakeOrigin;
uniform float seconds;uniform vec2 flood;
uniform sampler2D hydro,patterns,wake,probe,relief;
${skyCode}
vec3 reflection(vec3 p,vec3 r){
 vec3 sky=skyRadiance(r);
 // A cylindrical heightfield probe stores ridge shading, haze and coverage.
 float altitude=r.y/max(.01,length(r.xz));
 vec4 peaks=texture2D(probe,vec2(atan(r.x,r.z)/6.2831853+.5,clamp(altitude*.72,0.,1.)));
 vec3 hills=mix(vec3(.145,.194,.151),vec3(.39,.385,.364),peaks.b)*(.09+.91*phaseLight.x);
 sky=mix(sky,mix(hills*(.55+peaks.r),horizon,peaks.g),peaks.a);
 #ifdef DESKTOP_WATER
 // Trace the reflected ray against the survey to resolve local parallax.
 float range=7.;
 for(int i=0;i<22;i++){
 vec3 t=p+r*range;
 float terrain=dot(textureLod(relief,(t.xz+2052.)/4096.,0.).rg,vec2(1020.,3.984375));
 if(terrain>t.y+.45){sky=mix(hills,horizon,smoothstep(0.,1100.,range));break;}
 range*=1.27;
 }
 #endif
 return sky;
}
void main(){
 vec3 p=vPositionW;
 bool sheet=stream.y>.5;
 vec4 cell=texture2D(hydro,(p.xz+257.)/512.);
 float depth=cell.r*12.75;
 if(!sheet&&depth<.018)discard;
 vec2 flow=cell.gb*2.-1.;
 vec2 plane=sheet?vec2(p.x,p.y*.27):p.xz;
 float rate=(sheet?3.6:stream.x)*(1.+.4*flood.y);
 vec2 velocity=sheet?vec2(0.,-1.6):flow*rate*.19+vec2(.021,.013);
 float time=seconds*.46;
 float t=fract(time),b=fract(time+.5);
 vec2 q=plane*.28;
 vec3 ripple=mix(texture2D(patterns,q-velocity*t).rgb,texture2D(patterns,q-velocity*b).rgb,abs(2.*t-1.));
 vec2 shift=ripple.rg-.5;
 shift+=.37*(texture2D(patterns,q*2.31-velocity*seconds*.28).rg-.5);
 vec2 w=(p.xz-wakeOrigin)/12.+.5;
 if(all(greaterThan(w,vec2(0.)))&&all(lessThan(w,vec2(1.))))shift+=texture2D(wake,w).rg-.5;
 vec3 normal=normalize(vec3(shift.x*(.105+.18*rate),1.,shift.y*(.105+.18*rate)));
 vec3 eye=normalize(vEyePosition.xyz-p);
 vec3 ref=reflect(-eye,normal);
 float edge=clamp(dot(eye,normal),0.,1.);
 float fresnel=.052+.91*pow(1.-edge,3.7);
 float light=.11+.89*phaseLight.x;
 float churning=smoothstep(1.15,3.2,rate);
 float ring=abs(length(p.xz-impact.xz)-6.);
 float pool=(1.-smoothstep(0.,6.,ring))*(1.-smoothstep(0.,12.,abs(p.y-impact.y)));
 float foam=smoothstep(.49,.72,ripple.b+.22*churning+.31*pool+.19*(1.-smoothstep(.0,.52,depth)))*max(max(churning,pool),1.-smoothstep(.12,.48,depth));
 vec3 radiance;
 float alpha;
 if(sheet){
 float strand=grain(vec2(p.x*2.3,p.y*.048+seconds*(1.9+.6*flood.y)));
 float lace=grain(vec2(p.x*6.2,p.y*.23+seconds*6.));
 radiance=mix(vec3(.24,.34,.38),vec3(.95,.97,.97),clamp(strand*.89+lace*.4+shift.x*.34,0.,1.))*light;
 alpha=(1.+.21*flood.y)*(1.-smoothstep(.69+.15*strand,1.,abs(stream.x)))*(.23+.65*strand+.12*lace);
 }else{
 float bentDepth=texture2D(hydro,(p.xz+257.+shift*min(1.6,depth))/512.).r*12.75;
 vec3 trans=exp(-vec3(.87,.36,.27)*bentDepth);
 float bed=grain((p.xz+shift*.24)*4.3);
 vec3 body=mix(vec3(.037,.121,.145),vec3(.26,.32,.27)*(.71+.42*bed),trans)*light;
 body=mix(body,vec3(.23,.22,.135)*light,.49*flood.y);
 radiance=mix(body,reflection(p,ref),fresnel);
 float spec=pow(max(0.,dot(ref,solar)),275.);
 radiance+=spec*transmission*phaseLight.x*1.5;
 radiance=mix(radiance,vec3(.88,.924,.94)*light,min(1.,foam*(.92+.37*flood.y)));
 alpha=smoothstep(.01,.21,depth)*clamp(1.-exp(-.61*depth)+fresnel+.6*foam,.15,1.);
 if(vFogInfos.w>.02){radiance=vec3(.16,.41,.46)*light*(.86+.4*ripple.b);alpha=.92;}
 }
 vec4 color=vec4(radiance,alpha);
 #define FOG
 ${air}
 gl_FragColor=vec4(pow(max(color.rgb,vec3(0.)),vec3(2.2)),color.a);
}`;
export function bake(scene: Scene, bytes: Uint8Array, phone: boolean) {
  const data = RawTexture.CreateRGBATexture(
    bytes,
    256,
    256,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  data.wrapU = data.wrapV = Texture.CLAMP_ADDRESSMODE;
  scene.metadata.hydro = data;
  scene.metadata.waterClock = new Vector2(0, phone ? 0 : 1);
}
function waves(scene: Scene) {
  const bytes = new Uint8Array(256 * 256 * 4);
  const f = (x: number, z: number) =>
    noise((x & 255) / 8, (z & 255) / 8) +
    0.38 * noise((x & 255) / 3, (z & 255) / 3);
  for (let i = 0; i < 65536; i++) {
    const x = i % 256,
      z = i >> 8;
    bytes[4 * i] =
      128 + Math.max(-125, Math.min(125, 234 * (f(x + 1, z) - f(x - 1, z))));
    bytes[4 * i + 1] =
      128 + Math.max(-125, Math.min(125, 234 * (f(x, z + 1) - f(x, z - 1))));
    bytes[4 * i + 2] = Math.max(0, Math.min(255, 122 + 92 * f(x, z)));
    bytes[4 * i + 3] = 255;
  }
  const tex = RawTexture.CreateRGBATexture(
    bytes,
    256,
    256,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}
function panorama(h: Heightfield, scene: Scene) {
  const bytes = new Uint8Array(512 * 128 * 4);
  for (let i = 0; i < 512; i++) {
    const angle = (i / 512 - 0.5) * Math.PI * 2;
    let row = 0;
    for (let d = 24; d < 2040 && row < 128; d = d * 1.027 + 1) {
      const x = Math.sin(angle) * d,
        z = Math.cos(angle) * d,
        y = h.at(x, z);
      const top = Math.min(128, Math.round((128 * 0.72 * (y - 39)) / d));
      if (top <= row) continue;
      const normal = h.normal(x, z);
      const shade =
        0.44 +
        0.31 * normal[1] -
        0.31 * normal[0] +
        noise(x / 11, z / 11) * 0.2;
      const stone = h.mask(5, x, z);
      while (row < top) {
        const k = (i + 512 * row++) * 4;
        bytes[k] = Math.max(0, Math.min(255, 255 * shade));
        bytes[k + 1] = 255 * (1 - Math.exp(-d * 0.00135));
        bytes[k + 2] = 255 * stone;
        bytes[k + 3] = 255;
      }
    }
  }
  const tex = RawTexture.CreateRGBATexture(
    bytes,
    512,
    128,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  return tex;
}
export function surface(
  scene: Scene,
  water: Water,
  h: Heightfield,
  state: AtmosphereState,
  phone: boolean,
) {
  const mat = new ShaderMaterial(
    "Moving water",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "uv"],
      defines: phone ? [] : ["#define DESKTOP_WATER"],
      needAlphaBlending: true,
      uniforms: [...mistNames,
        "worldViewProjection",
        "vEyePosition",
        "vFogInfos",
        "vFogColor",
        "impact","flood",
        "wakeOrigin",
        "seconds",
        "solar",
        "lunar",
        "transmission",
        "horizon",
        "weather",
        "phaseLight",
        "clockAngle",
      ],
      samplers: ["airAtlas","hydro", "patterns", "wake", "probe", "relief"],
    },
  );
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  bindSky(mat, state);
  const path = water.path,
    lip = path.find((p) => p.z === 154)!,
    bottom = path.find((p) => p.z === 144)!;
  const impact = new Vector3(bottom.x, bottom.y, bottom.z - 2);
  mat
    .setTexture("hydro", scene.metadata.hydro)
    .setTexture("patterns", waves(scene))
    .setTexture("probe", panorama(h, scene))
    .setTexture("relief", scene.metadata.relief)
    .setVector3("impact", impact);
  const eye = new Vector4(),
    fog = new Vector4();
  mat.onBindObservable.add(() => {
    const c = scene.activeCamera!.globalPosition;
    mat
      .setVector4("vEyePosition", eye.set(c.x, c.y, c.z, 1))
      .setVector4(
        "vFogInfos",
        fog.set(2, scene.fogStart, scene.fogEnd, scene.fogDensity),
      )
      .setColor3("vFogColor", scene.fogColor);
  });
  const meshes: Mesh[] = [];
  function section(
    start: number,
    end: number,
    columns: number,
    step: number,
    layer = -1,
  ) {
    const mesh = new Mesh(layer < 0 ? "water" : "cascade", scene),
      v = new VertexData(),
      pos = [],
      uv = [],
      idx = [];
    for (let j = start; ; j = Math.min(end, j + step)) {
      const p = path[j],
        t = (j - start) / (end - start);
      for (let i = 0; i <= columns; i++) {
        const u = (i / columns) * 2 - 1,
          k = pos.length / 3;
        if (layer >= 0) {
          const x =
            lip.x +
            u * (lip.r + (3 + layer) * (1 - t)) +
            0.34 * Math.sin(t * 3 + layer);
          pos.push(
            x,
            bottom.y + (lip.y - bottom.y) * t,
            lip.z -
              10 * (1 - t) -
              Math.sin(t * Math.PI) *
                (1.6 + layer * 0.74 + 0.57 * Math.sin(8 * u + layer)) -
              layer * 0.33,
          );
        } else pos.push(p.x + u * (p.r + 2), p.y, p.z);
        uv.push(layer < 0 ? p.speed : u, layer < 0 ? 0 : 1);
        if (j > start && i > 0)
          idx.push(
            k - columns - 2,
            k - 1,
            k,
            k - columns - 2,
            k,
            k - columns - 1,
          );
      }
      if (j === end) break;
    }
    v.positions = pos;
    v.uvs = uv;
    v.indices = idx;
    v.applyToMesh(mesh);
    mesh.material = mat;
    mesh.isPickable = false;
    meshes.push(mesh);
    return mesh;
  }
  for (let i = 0; i < path.length - 1;) {
    const z = path[i].z;
    if (z === 144) {
      for (let l = 0; l < 3; l++) section(i, i + 5, 36, 1, l);
      i += 5;
      continue;
    }
    const end =
      z === -68
        ? i + 72
        : Math.min(
            i + 16,
            path.length - 1,
            path.findIndex(
              (p) => p.z === (z < -68 ? -68 : z < 144 ? 144 : 234),
            ),
          );
    const lake = z === -68;
    const m = section(i, end, lake ? 56 : 16, 1);
    if (!lake) m.addLODLevel(phone ? 135 : 255, section(i, end, 5, 2));
    i = end;
  }
  return { mat, meshes, impact };
}
