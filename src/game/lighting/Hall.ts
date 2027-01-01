import {
  Mesh,
  Scene,
  ShadowGenerator,
  VertexData,
  TransformNode,
  MeshBuilder,
  Color3,
  StandardMaterial,
} from "@babylonjs/core";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import { cellId } from "../../sim/reach";
import type { Solid } from "../../sim/space";
import type { Water } from "../../sim/water";
import { bind } from "../materials/library";
import { surfaces, type Surface } from "../materials/registry";
import { deck, type Light } from "./LightManager";
import { shell } from "./shell";
import type { Lighting } from "./Lighting";
import { glow } from "./glow";
import bake from "./bake.json";

export function hall(
  scene: Scene,
  shadow: ShadowGenerator,
  proxies: Map<number, Solid[]>,
  hero: TransformNode,
  water: Water,
) {
  const lights: Lighting = scene.metadata.local;
  const box = VertexData.CreateBox({ size: 1 });
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  function beam(
    id: Surface | "paper" | "flame",
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    roll = 0,
  ) {
    const start = positions.length / 3,
      a = Math.cos(angle),
      b = Math.sin(angle),
      c = Math.cos(roll),
      s = Math.sin(roll);
    const spec = id === "paper" || id === "flame" ? null : surfaces[id];
    for (let i = 0; i < box.positions!.length; i += 3) {
      const u = box.positions![i] * w,
        v = box.positions![i + 1] * h,
        t = box.positions![i + 2] * d;
      const X = x + c * u - s * v,
        Y = y + (s * u + c * v) * a - t * b,
        Z = z + (s * u + c * v) * b + t * a;
      positions.push(X, Y, Z);
      const n = box.normals!,
        nx = n[i],
        ny = n[i + 1],
        nz = n[i + 2];
      normals.push(
        c * nx - s * ny,
        (s * nx + c * ny) * a - nz * b,
        (s * nx + c * ny) * b + nz * a,
      );
      const k =
        (Math.round(Math.max(0, Math.min(5, (Z + 271) / 2.2 + 2))) * 3 +
          Math.round(Math.max(0, Math.min(2, (Y - deck) / 1.7)))) *
          5 +
        Math.round(Math.max(0, Math.min(4, X / 2.2 + 2)));
      const occlusion =
        Z < -264 && Y < deck + 4 ? 0.68 + (0.32 * bake.probes[k * 4]) / 255 : 1;
      colors.push(
        (spec?.index ?? (id === "paper" ? 16 : 17)) / 18,
        (spec?.metres ?? 1) / 4,
        occlusion,
        1,
      );
    }
    for (const i of box.indices!) indices.push(i + start);
  }
  function solid(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const key = cellId(x, z),
      list = proxies.get(key) ?? [];
    list.push({
      kind: "box",
      x,
      z,
      halfX: w / 2,
      halfZ: d / 2,
      bottom: y - h / 2,
      top: y + h / 2,
    });
    proxies.set(key, list);
  }
  const sources: Light[] = [];
  function lantern(x: number, y: number, z: number, inside = false) {
    const l = lights.manager.add({
      x,
      y,
      z,
      power: inside ? 4.8 : 5.6,
      importance: 1,
      category: inside ? "interior" : "lantern",
      preset: "oil",
    });
    sources.push(l);
    beam("flame", x, y, z, 0.39, 0.54, 0.39);
    for (const sign of [-1, 1]) {
      beam("timber", x, y + sign * 0.3, z, 0.52, 0.08, 0.52);
      for (const other of [-1, 1])
        beam(
          "timber",
          x + sign * 0.19,
          y,
          z + other * 0.19,
          0.034,
          0.58,
          0.034,
        );
    }
    beam("tile", x, y + 0.38, z, 0.62, 0.09, 0.62);
    beam("tile", x, y + 0.46, z, 0.4, 0.09, 0.4);
    beam("timber", x, y + 0.54, z, 0.13, 0.12, 0.13);
  }
  beam("masonry", 0, deck - 4, -266.99, 11, 7.94, 19.02);
  beam("steps", 0, deck - 0.09, -266.99, 11.04, 0.18, 19.02);
  for (let i = 0; i < 9; i++)
    beam(
      "steps",
      0,
      151.33 + i * 0.18 - 1.2,
      -251.36 - i * 0.72,
      4.8,
      2.4,
      0.72,
    );
  for (const [x, y, z, w, h, d] of shell) {
    // Seat the wooden floor just above the stone apron to avoid coplanar faces.
    if (y < 0) {
      beam("timber", x, deck, -271 + z, w, 0.024, d);
      continue;
    }
    beam(
      y === 2 && w === 3.5 ? "plaster" : "timber",
      x,
      deck + y,
      -271 + z,
      w,
      h,
      d,
    );
    if (y > 0) solid(x, deck + y, -271 + z, w, h, d);
  }
  for (const side of [-1, 1]) {
    const X = side * 2.17;
    for (const i of [0, 4, 8]) {
      const y = 151.33 + i * 0.18,
        z = -251.36 - i * 0.72;
      beam("masonry", X, y + 0.56, z, 0.29, 1.23, 0.29);
      beam("limestone", X, y + 0.12, z, 0.51, 0.32, 0.51);
      lantern(X, y + 1.48, z);
    }
    solid(X, deck, -254.3, 0.43, 4, 6.55);
    for (const lift of [0.43, 0.94])
      beam("timber", X, 152.05 + lift, -254.24, 0.12, 0.11, 6.15, 0.245);
    for (const z of [-258, -261, -264]) {
      beam("timber", side * 5, deck + 0.68, z, 0.24, 1.4, 0.24);
      lantern(side * 5, deck + 1.62, z);
    }
    for (const lift of [0.4, 0.95])
      beam("timber", side * 5, deck + lift, -261.9, 0.12, 0.12, 8.6);
    solid(side * 5, deck, -262, 0.42, 3.8, 8.5);
    solid(side * 3.9, deck - 2, -257.65, 3.1, 4.6, 0.35);
    beam("masonry", side * 3.9, deck + 0.13, -257.65, 3.1, 0.3, 0.35);
    for (const x of [1.57, 4.9]) {
      beam("timber", side * x, deck + 2, -265.82, 0.32, 4.15, 0.39);
      beam("limestone", side * x, deck + 0.24, -265.82, 0.48, 0.48, 0.49);
    }
    for (const y of [0.5, 3.5, 3.94])
      beam("timber", side * 3.25, deck + y, -265.86, 3.5, 0.18, 0.17);
    beam("timber", side * 2.25, deck + 3.46, -265.32, 0.04, 1, 0.04);
    lantern(side * 2.25, deck + 2.58, -265.32);
    for (const dz of [-1.54, 1.54]) {
      beam("paper", side * 5, deck + 2.1, -271 + dz, 0.05, 2.21, 2.8);
      solid(side * 5, deck + 2.1, -271 + dz, 0.14, 2.21, 2.8);
      for (let i = -4; i <= 4; i++)
        beam(
          "timber",
          side * 5,
          deck + 2.1,
          -271 + dz + i * 0.34,
          0.14,
          2.2,
          0.052,
        );
      for (let i = -2; i <= 2; i++)
        beam(
          "timber",
          side * 5,
          deck + 2.1 + i * 0.43,
          -271 + dz,
          0.16,
          0.055,
          2.82,
        );
    }
    for (const dz of [-2, 2]) {
      beam("timber", side * 3, deck + 3.44, -271 + dz, 0.035, 1.18, 0.035);
      lantern(side * 3, deck + 2.5, -271 + dz, true);
    }
    if (side === 1)
      for (const z of [-275, -273, -271, -269, -267])
        beam("timber", 0, deck + 3.68, z, 10, 0.38, 0.23);
    // Overlapping concave courses and lifted tips
    for (let j = 0; j < 6; j++) {
      const rise = 0.57 - 0.075 * j,
        y = 6.19 - 0.57 * (j + 0.5) + 0.0375 * j * j;
      const z = -271 + side * (j + 0.5) * 1.08;
      beam("tile", 0, deck + y, z, 11.4, 0.17, 1.32, side * rise);
      for (const end of [-1, 1])
        beam(
          "tile",
          end * 6.18,
          deck + y + 0.16,
          z,
          1.24,
          0.18,
          1.34,
          side * rise,
          end * 0.29,
        );
    }
    beam("timber", 0, deck + 3.98, -271 + side * 6.13, 11.7, 0.27, 0.3);
    beam(
      "tile",
      side * 5.72,
      deck + 6.38,
      -271,
      1.83,
      0.31,
      0.42,
      0,
      side * 0.34,
    );
  }
  beam("tile", 0, deck + 6.21, -271, 10.8, 0.34, 0.49);
  beam("timber", 0, deck + 0.53, -274.98, 4.8, 1.06, 1.15);
  solid(0, deck + 0.53, -274.98, 4.8, 1.06, 1.15);
  beam("plaster", 0, deck + 2.41, -275.84, 1.52, 2.6, 0.09);
  for (const x of [-1.65, 1.65]) {
    beam("limestone", x, deck + 1.22, -274.94, 0.24, 0.32, 0.24);
    beam("flame", x, deck + 1.47, -274.94, 0.075, 0.19, 0.075);
    sources.push(
      lights.manager.add({
        x,
        y: deck + 1.48,
        z: -274.94,
        power: 2.4,
        importance: 1,
        preset: "candle",
        category: "interior",
      }),
    );
  }
  // A recessed brazier with a stone rim and iron grate.
  beam("masonry", 0, deck + 1.15, -274.96, 1.12, 0.2, 0.71);
  beam("flame", 0, deck + 1.26, -274.96, 0.91, 0.06, 0.54);
  for (let j = -4; j <= 4; j++)
    beam("timber", j * 0.108, deck + 1.3, -274.96, 0.042, 0.04, 0.6);
  sources.push(
    lights.manager.add({
      x: 0,
      y: deck + 1.4,
      z: -274.96,
      power: 3.1,
      importance: 1.25,
      preset: "torch",
      category: "interior",
    }),
  );
  const mesh = new Mesh("Lantern Stair and hall", scene);
  Object.assign(new VertexData(), {
    positions,
    normals,
    colors,
    indices,
  }).applyToMesh(mesh);
  mesh.material = bind(
    new CustomMaterial("Hall", scene),
    "",
    `
 // Broad static bounce remains under lamps outside the dynamic budget.
 vec3 rel=vec3(abs(posWS.x),posWS.y-152.77,posWS.z+271.);
 float footLight=length(vec2(rel.x-2.25,rel.z-5.68));
 float shrine=length(vec2(rel.x,rel.z+4.));
 float ambientLamp=.35/(1.+footLight*footLight)+.38/(1.+shrine*shrine*.6)+.12/(1.+abs(rel.x-5.)*2.);
 color.rgb+=lambert*vec3(1.,.66,.37)*ambientLamp*lamplight.x;
 if(hallID>15.5){
 float pulse=.96+.025*sin(lamplight.z*4.+floor(posWS.z)*5.);
 vec3 paperTint=mix(vec3(.65,.66,.62),vec3(.89,.666,.397),lamplight.x);
 color.rgb=hallID>16.5?mix(vec3(.72,.59,.39),vec3(1.,.798,.45)*pulse,max(lamplight.x,step(posWS.z,-266.))):paperTint;
 }`,
  ).Fragment_Custom_Diffuse(`
 #define REACH_RELATIVE
 vec3 posWS=vPositionW+mapOrigin;
 float hallID=floor(baseColor.r*18.+.5);
 float idWS=min(15.,hallID);
 vec2 reachRM=vec2(.8,0.);
 vec2 uvWS=projectRock(posWS,normalW)/max(.2,4.*baseColor.g);
 baseColor.rgb=hueAt(uvWS,idWS)*baseColor.b;
 finishSurface(baseColor.rgb,normalW,reachRM,uvWS,idWS,posWS,.42);`);
  mesh.receiveShadows = true;
  mesh.addLODLevel(230, null);
  shadow.addShadowCaster(mesh);
  glow(scene, sources, water, lights);
  const carry = MeshBuilder.CreateCylinder(
    "Traveller lamp",
    { height: 0.25, diameter: 0.18, tessellation: 10 },
    scene,
  );
  carry.parent = hero;
  carry.position.set(0.39, 0.67, 0.11);
  const mat = new StandardMaterial("Silk", scene);
  mat.emissiveColor = new Color3(1, 0.73, 0.36);
  mat.disableLighting = true;
  carry.material = mat;
  const iron = new StandardMaterial("Lamp frame", scene);
  iron.diffuseColor = new Color3(0.15, 0.11, 0.07);
  for (const sign of [-1, 1]) {
    const rim = MeshBuilder.CreateCylinder(
      "Lamp rim",
      { height: 0.028, diameter: 0.215, tessellation: 10 },
      scene,
    );
    rim.parent = carry;
    rim.position.y = sign * 0.12;
    rim.material = iron;
  }
  const loop = MeshBuilder.CreateTorus(
    "Lamp loop",
    { diameter: 0.16, thickness: 0.012, tessellation: 12 },
    scene,
  );
  loop.parent = carry;
  loop.material = iron;
  loop.position.y = 0.15;
  loop.rotation.x = Math.PI / 2;
  const hand = lights.manager.add({
    x: 0,
    y: 0,
    z: 0,
    power: 0,
    importance: 40,
    preset: "oil",
    category: "torch",
  });
  carry.setEnabled(false);
  return (enabled: boolean) => {
    carry.setEnabled(enabled);
    if (!enabled) {
      hand.power = 0;
      return;
    }
    carry.computeWorldMatrix(true);
    const p = carry.absolutePosition;
    hand.x = p.x;
    hand.y = p.y;
    hand.z = p.z;
    hand.power = 4;
  };
}
