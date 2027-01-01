import {
  Mesh,
  Scene,
  ShaderMaterial,
  VertexData,
  Engine,
} from "../engine";
import type { Water } from "../../sim/water";
import type { Light } from "./LightManager";
import type { Lighting } from "./Lighting";
// Emissive-only batch. The opaque depth buffer masks occluded sources.
export function glow(
  scene: Scene,
  lights: Light[],
  water: Water,
  local: Lighting,
) {
  const m = new ShaderMaterial(
    "Source veil",
    scene,
    {
      vertexSource: `precision highp float;
 attribute vec3 position;attribute vec2 uv;attribute vec4 color;
 uniform mat4 worldView,projection; uniform vec4 clock;
 varying vec2 point;varying vec4 tone;
 void main(){
 vec4 eye=worldView*vec4(position,1.);
 point=uv;float bug=color.x;float phase=color.y+clock.z;
 float gain=mix(mix(clock.x,1.,color.z),clock.w*(.5+.5*sin(phase*2.)),bug);
 eye.xy+=bug*vec2(.8*sin(phase),.34*cos(1.4*phase));
 float farGlow=smoothstep(35.,128.,eye.z);
 eye.z-=min(.32,.22*eye.z)*(1.-bug);
 eye.xy+=uv*mix(.94+farGlow*1.4,.065,bug);
 tone=vec4(mix(vec3(1.,.59,.22),vec3(.91,1.,.52),bug),gain*mix(.31+.42*farGlow,1.,bug)*(1.-smoothstep(110.,175.,eye.z)));
 gl_Position=projection*eye;
 }`,
      fragmentSource: `precision highp float;
 varying vec2 point;varying vec4 tone;uniform sampler2D falloff;
 void main(){float r=dot(point,point);gl_FragColor=vec4(pow(tone.rgb,vec3(2.2)),tone.a*texture2D(falloff,point*.5+.5).g*max(0.,1.-r));}`,
    },
    {
      attributes: ["position", "uv", "color"],
      uniforms: ["worldView", "projection", "clock"],
      samplers: ["falloff"],
      needAlphaBlending: true,
    },
  );
  m.setVector4("clock", local.sky).setTexture("falloff", local.cookies);
  m.disableDepthWrite = true;
  m.backFaceCulling = false;
  m.alphaMode = Engine.ALPHA_ADD;
  function batch(
    name: string,
    centres: { x: number; y: number; z: number }[],
    bug: number,
  ) {
    const mesh = new Mesh(name, scene),
      positions: number[] = [],
      uvs: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    for (const { x, y, z } of centres) {
      const k = positions.length / 3;
      for (let i = 0; i < 4; i++) {
        positions.push(x, y, z);
        colors.push(bug, k * 1.34, z < -266 ? 1 : 0, 1);
      }
      uvs.push(-1, -1, 1, -1, 1, 1, -1, 1);
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    Object.assign(new VertexData(), {
      positions,
      indices,
      colors,
      uvs,
    }).applyToMesh(mesh);
    mesh.material = m;
    mesh.addLODLevel(180, null);
  }
  batch("Silk halos", lights, 0);
  const bugs = water.path
    .filter((p) => p.type === "lake")
    .slice(0, 48)
    .map((p, i) => ({
      x: p.x + p.r * 0.85 * Math.sin(i * 12.165),
      y: p.y + 0.7 + 0.5 * Math.cos(i * 3),
      z: p.z,
    }));
  if (bugs.length) batch("Reed fireflies", bugs, 1);
}
