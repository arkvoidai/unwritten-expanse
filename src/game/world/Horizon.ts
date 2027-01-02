import {fields,mistNames} from "../atmosphere/mist/MistState"
import {
  Mesh,
  Scene,
  ShaderMaterial,
  Vector4,
  VertexData,
} from "../engine";
import { clamp, noise, Heightfield } from "../../sim/height";
import { air } from "./atmosphere/Aerial";
import type { AtmosphereState } from "./atmosphere/AtmosphereState";
import plan from "../../../tools/world-gen/plan.json";

// Continuous square survey perimeter, blending to circular ranges.
// Sample the coarse folds in the same tilted valley coordinates as world-gen.
function summit(x: number, z: number, layer: number) {
  const f = 1 / (980 + layer * 730);
  const u =
    (x -
      plan.valleyX +
      plan.ridgeTilt * z +
      plan.valleyBend * Math.sin(z / 397)) *
    f;
  const v = z * f,
    phase = (plan.seed - 932) * 0.013;
  let ridges = 0,
    amplitude = 1;
  for (let j = 0; j < 6; j++) {
    const k = 2.08 ** j;
    const a = 1 - Math.abs(noise((u + 0.29 * v) * k + phase + 24, v * k));
    ridges += a * a * amplitude;
    amplitude *= 0.49 * (0.65 + 0.35 * a);
  }
  return ridges;
}
export function horizon(scene: Scene, h: Heightfield, state: AtmosphereState) {
  const mesh = new Mesh("Outer ranges", scene),
    v = new VertexData();
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const count = 1024;
  const ranges = [
    0, 0, 4680, 5630, 6550, 7220, 7770, 8300, 10000, 13000, 16700, 21000, 27200,
    34400, 40000,
  ];
  for (let k = 0; k < ranges.length; k++)
    for (let i = 0; i < count; i++) {
      const side = i >> 8,
        t = (i % 256) / 128 - 1;
      const a = [1, -t, -1, t][side],
        b = [t, 1, -t, -1][side],
        l = Math.hypot(a, b);
      const X = 4096 * a,
        Z = 4096 * b;
      const radius = ranges[k],
        s = clamp((radius - 4096) / 2600);
      const x = k < 2 ? X : a * radius * (1 - s + s / l),
        z = k < 2 ? Z : b * radius * (1 - s + s / l);
      const theta = Math.atan2(x, z);
      const layer = Math.floor((k - 2) / 3);
      let y = h.at(X, Z) - (k === 0 ? 170 : 0);
      if (k >= 2) {
        const crest = (k - 4) % 3 === 0;
        const ridged = summit(x, z, layer);
        const scale = [790, 1420, 2480, 4200, 4700][layer];
        const giant = Math.max(0, Math.cos(4 * theta + 0.7 * layer)) ** 16;
        const saddle = 1 - 0.82 * Math.max(0, -Math.cos(theta)) ** 15;
        y =
          (0.23 + ridged * 0.66 + giant * 0.58) *
          scale *
          (crest ? 1 : 0.45) *
          saddle;
      }
      positions.push(x, y, z);
      const snow = clamp((y - 2700 + 320 * noise(x / 750, z / 740)) / 1250);
      // Light the coarse fold itself. Differentiating long, narrow ring
      // triangles in screen space produces false vertical grooves.
      const step = 145 + layer * 120;
      const dx = summit(x - step, z, layer) - summit(x + step, z, layer);
      const dz = summit(x, z - step, layer) - summit(x, z + step, layer);
      colors.push(0.91 + 0.07 * noise(x / 536, z / 532), snow, dx, dz);
      if (k) {
        const p = (k - 1) * count + i,
          q = (k - 1) * count + ((i + 1) % count);
        indices.push(p, q, q + count, p, q + count, p + count);
      }
    }
  v.positions = positions;
  v.indices = indices;
  v.colors = colors;
  v.applyToMesh(mesh);
  mesh.isPickable = false;
  const m = new ShaderMaterial(
    "High country",
    scene,
    {
      vertexSource: `precision highp float;
 attribute vec3 position;attribute vec4 color;
 uniform mat4 worldViewProjection;varying vec3 vPositionW;varying vec4 shade;
 void main(){vPositionW=position;shade=color;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;
 ${fields}
 varying vec3 vPositionW;varying vec4 shade;uniform vec4 vEyePosition,vFogInfos;uniform vec3 vFogColor;uniform vec4 direct;
 void main(){
 vec3 n=normalize(vec3(shade.z,.68,shade.w));
 float sun=max(0.,dot(n,direct.xyz));
 float veins=.009*sin(vPositionW.y*.036+vPositionW.x*.012+sin(vPositionW.z*.013));
 vec3 stone=mix(vec3(.245,.295,.351),vec3(.86,.88,.89),shade.y*smoothstep(.25,.86,n.y));
 vec4 color=vec4((stone*shade.x+veins)*(.13+direct.w*(.71+.39*sun)),1.);
 #define FOG
 #define OUTER_RANGES
 ${air}
 gl_FragColor=vec4(pow(max(color.rgb,vec3(0.)),vec3(2.2)),color.a);}`,
    },
    {
      attributes: ["position", "color"],samplers:["airAtlas"],
      uniforms: [...mistNames,
        "worldViewProjection",
        "vFogInfos",
        "vFogColor",
        "vEyePosition",
        "direct",
      ],
    },
  );
  scene.metadata.mist.bind(m);
  m.backFaceCulling = false;
  mesh.material = m;
  const eye = new Vector4(),
    fog = new Vector4(),
    direct = new Vector4();
  scene.onBeforeRenderObservable.add(() => {
    const c = scene.activeCamera!.position,
      s = state.current;
    if (scene.fogDensity < 0.02) {
      const edge = clamp((Math.max(Math.abs(c.x), Math.abs(c.z)) - 3610) / 428);
      scene.fogDensity = s.fog * (1 + 6.5 * edge * edge);
    }
    m.setVector4("vEyePosition", eye.set(c.x, c.y, c.z, 1))
      .setVector4("direct", direct.set(s.sx, s.sy, s.sz, s.light))
      .setVector4(
        "vFogInfos",
        fog.set(2, scene.fogStart, scene.fogEnd, scene.fogDensity),
      )
      .setColor3("vFogColor", scene.fogColor);
  });
  return mesh;
}
