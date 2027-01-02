import {
  Scene,
  ShaderMaterial,
  Mesh,
  Vector3,
  Vector4,
  VertexData,
} from "../../engine";
import { random } from "../../../sim/relief";
import type { Heightfield } from "../../../sim/height";
import type { Water } from "../../../sim/water";
import type { MistState } from "./MistState";
import landmarks from "../../../../world/landmarks.json";
// One GPU batch, ages reconstructed from a seed and a shared clock. No feedback buffers.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 worldView,projection;
uniform vec4 weatherFx,drift,zone;
varying vec2 corner;
varying vec4 sprite;
void main(){
 float kind=color.r,seed=color.g,cycle=weatherFx.x;
 vec3 p=position;
 float age=fract(seed+cycle*(.095+.035*color.b));
 float alpha=sin(age*3.141593),r=1.;
 vec2 size=vec2(1.);
 if(kind<.5){
 p.y+=age*9.;p.xz+=drift.xy*age*5.;
 r=3.+age*5.;alpha*=.078*drift.w;
 }else if(kind<1.5){
 age=fract(seed+cycle*1.07);
 p.y+=age*(1.-age)*4.*(1.+color.b);
 p.z-=age*1.8;
 size=vec2(.038,.135);alpha=.6*sin(age*3.141593)*drift.w;
 }else if(kind<2.5){
 p.z-=age*2.5;p.y+=age*.63;
 size=vec2(.62,.32);alpha*=.28*drift.w;
 }else if(kind<3.5){
 p.xz+=drift.xy*age*4.;
 size=vec2(4.2,.73);alpha*=.11*drift.z;
 }else if(kind<4.5){
 p+=vec3(sin(cycle+seed*19.),cos(cycle*.65+seed*41.),sin(cycle*.31+seed*14.))*.4;
 r=.009+color.b*.014;alpha*=zone.x;
 }else{
 p.xz+=drift.xy*age*27.;
 size=vec2(52.,10.+color.b*11.);alpha*=.28*drift.z;
 }
 vec4 eye=worldView*vec4(p,1.);
 alpha*=smoothstep(r*.68,r*1.8,eye.z)*(1.-smoothstep(.7,1.,eye.z/color.a));
 if(alpha<.001){gl_Position=vec4(2.,2.,2.,1.);return;}
 eye.xy+=uv*r*size;
 gl_Position=projection*eye;corner=uv;sprite=vec4(alpha,kind,age,seed);
}`;
const fragmentSource = `
precision highp float;
varying vec2 corner;
varying vec4 sprite;
uniform sampler2D airAtlas;
uniform sampler2D viewZ;
uniform vec4 weatherFx;
uniform vec3 lightTint;
void main(){
 float r=dot(corner,corner);
 if(r>1.)discard;
 float alpha=sprite.x*(1.-smoothstep(.01,1.,r));
 if(sprite.y<.5 || sprite.y>1.5&&sprite.y<3.5 || sprite.y>4.5){
 // Crossfade adjacent cells of the periodic noise atlas.
 float frame=sprite.z*4.;
 vec2 uv=corner*.115+sprite.w;
 float a=texture2D(airAtlas,uv+floor(frame)*.25).b;
 float b=texture2D(airAtlas,uv+(floor(frame)+1.)*.25).b;
 alpha*=smoothstep(.17,.78,mix(a,b,fract(frame)))*1.5;
 }
 if(weatherFx.w>.5){
 vec2 uv=gl_FragCoord.xy/weatherFx.yz;
 #ifdef WEBGPU
 uv.y=1.-uv.y;
 #endif
 float z=texture2D(viewZ,uv).r;
 if(z>0.)alpha*=smoothstep(0.,sprite.y>4.5?12.:1.8,z-1./gl_FragCoord.w);
 }
 gl_FragColor=vec4(lightTint,alpha);
}`;
export function particlesInAir(
  scene: Scene,
  h: Heightfield,
  water: Water,
  impact: Vector3,
) {
  const mist: MistState = scene.metadata.mist;
  mist.plume.set(impact.x, impact.y + 3, impact.z, 1);
  const mesh = new Mesh("Drifting air", scene),
    rng = random(4512);
  const mat = new ShaderMaterial(
    "Condensation",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "uv", "color"],
      uniforms: [
        "worldView",
        "projection",
        "weatherFx",
        "drift",
        "zone",
        "lightTint",
      ],
      samplers: ["airAtlas", "viewZ"],
      needAlphaBlending: true,
    },
  );
  const depth = scene.metadata.airDepth?.getDepthMap();
  mat
    .setTexture("airAtlas", mist.atlas)
    .setTexture("viewZ", depth ?? mist.atlas);
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  const count = mist.desktop
    ? 280
    : scene.metadata.device.tier === "low"
      ? 80
      : 144;
  const rapids = water.path.filter((p) => p.type === "river" && p.speed > 1.15);
  const pos = new Float32Array(count * 12),
    colors: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const local: { i: number; x: number; z: number; dust: boolean }[] = [];
  function point(i: number, x: number, y: number, z: number) {
    for (let j = 0; j < 4; j++) pos.set([x, y, z], i * 12 + j * 3);
  }
  for (let i = 0; i < count; i++) {
    const kind = [0, 1, 0, 2, 3, 4, 4, 5, 1, 4][i % 10],
      seed = rng(),
      size = rng();
    if (kind === 5) {
      const a = landmarks[Math.floor(i / 10) % landmarks.length];
      point(i, a.x, h.at(a.x, a.z) + a.height * (0.48 + rng() * 0.36), a.z);
    } else if (kind === 3 || kind === 4)
      local.push({ i, x: rng(), z: rng(), dust: kind === 4 });
    else if (kind === 2 && rapids.length) {
      const a = rapids[Math.floor(rng() * rapids.length)];
      point(i, a.x + (rng() - 0.5) * a.r * 1.6, a.y + 0.15, a.z);
    } else
      point(
        i,
        impact.x + (rng() - 0.5) * 16,
        impact.y + 0.1,
        impact.z + rng() * 4 - 3,
      );
    for (let j = 0; j < 4; j++) {
      uvs.push(j === 0 || j === 3 ? -1 : 1, j < 2 ? -1 : 1);
      colors.push(kind, seed, size, [280, 72, 165, 65, 14, 1650][kind]);
    }
    const k = i * 4;
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  Object.assign(new VertexData(), {
    positions: pos,
    colors,
    indices,
    uvs,
  }).applyToMesh(mesh, true);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  // A partial draw is no longer a global submesh. Transparent sorting
  // still needs the batch bounds when adaptive quality halves its indices.
  mesh.subMeshes[0].setBoundingInfo(mesh.getBoundingInfo());
  const fx = new Vector4(),
    drift = new Vector4(),
    zone = new Vector4(),
    light = new Vector3();
  scene.onBeforeRenderObservable.add(() => {
    const c = scene.activeCamera!.position,
      s = mist.atmosphere.current,
      e = scene.getEngine();
    let dirty = false;
    for (const { i, x, z, dust } of local) {
      const span = dust ? 24 : 110;
      const px = span * (x + Math.round(c.x / span - x)),
        pz = span * (z + Math.round(c.z / span - z));
      const y = dust ? 7 * (Math.round(c.y / 7 - x) + x) : 0;
      if (
        pos[i * 12] === Math.fround(px) &&
        pos[i * 12 + 2] === Math.fround(pz) &&
        (!dust || pos[i * 12 + 1] === Math.fround(y))
      )
        continue;
      point(
        i,
        px,
        dust ? y : h.slope(px, pz) < 0.45 ? h.at(px, pz) + 0.56 : -400,
        pz,
      );
      dirty = true;
    }
    if (dirty) mesh.updateVerticesData("position", pos);
    mist.live =
      mist.enabled && scene.fogDensity < 0.02 ? mist.settings.particles : 0;
    mesh.subMeshes[0].indexCount = mist.live * 6;
    mesh.setEnabled(mist.live > 0);
    const dust =
      scene.metadata.local.sky.y * 0.44 + mist.shafts * h.forest(c.x, c.z);
    mat
      .setVector4(
        "weatherFx",
        fx.set(mist.time, e.getRenderWidth(), e.getRenderHeight(), +!!depth),
      )
      .setVector4(
        "drift",
        drift.set(s.windX, s.windZ, mist.vapour.z, mist.plume.w),
      )
      .setVector4("zone", zone.set(dust, 0, 0, 0))
      .setVector3(
        "lightTint",
        light.set(
          (s.fr + 0.16 * s.flux) ** 2,
          (s.fg + 0.15 * s.flux) ** 2,
          (s.fb + 0.13 * s.flux) ** 2,
        ),
      );
  });
}
