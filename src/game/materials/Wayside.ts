import {
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  Texture,
  VertexData,
  Color3,
  Material,
} from "../engine";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import { bind, surfaceURL } from "./library";
import { surfaces, Surface } from "./registry";
import type { Heightfield } from "../../sim/height";
import type { Solid } from "../../sim/space";

// A single batch of overlapping roof courses, beams and rubble plinth.
// Vertex colour encodes the atlas index, repeat period and porosity.
export function wayside(
  scene: Scene,
  h: Heightfield,
  colliders: Solid[],
  shadow: ShadowGenerator,
) {
  const x = -6,
    z = -240,
    y = h.at(x, z);
  const parts: Mesh[] = [];
  function add(mesh: Mesh, id: Surface, u: number, v: number, w: number) {
    const def = surfaces[id];
    mesh.position.set(x + u, y + v, z + w);
    const c = new Float32Array(mesh.getTotalVertices() * 4);
    for (let i = 0; i < c.length; i += 4)
      c.set([def.index / 16, def.metres / 4, def.wet, 1], i);
    mesh.setVerticesData("color", c);
    parts.push(mesh);
    return mesh;
  }
  function beam(
    id: Surface,
    u: number,
    v: number,
    w: number,
    width: number,
    height: number,
    depth: number,
  ) {
    return add(
      MeshBuilder.CreateBox(id, { width, height, depth }, scene),
      id,
      u,
      v,
      w,
    );
  }
  beam("masonry", 0, -0.04, 0, 5.46, 1.55, 0.68);
  beam("plaster", 0, 1.49, 0, 5.1, 1.56, 0.39);
  beam("timber", 0, 2.32, 0, 5.72, 0.21, 0.56);
  beam("timber", 0, 0.8, 0, 5.25, 0.16, 0.45);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const u = side * (2.46 - j * 0.05);
      beam("timber", u, 2.47 - j * 0.12, 0, 0.21, 0.115, 1.34 - 0.24 * j);
    }
    beam("timber", side * 2.46, 1.49, 0, 0.29, 1.62, 0.52);
    beam("limestone", side * 2.46, 0.54, 0, 0.5, 0.55, 0.8);
    beam("tile", 0, 2.59, side * 0.34, 5.89, 0.115, 0.86).rotation.x =
      side * 0.39;
    for (let i = -14; i <= 14; i++) {
      const t = add(
        MeshBuilder.CreateCylinder(
          "cap",
          { height: 0.86, diameter: 0.117, tessellation: 8 },
          scene,
        ),
        "tile",
        0.2 * i,
        2.66,
        side * 0.34,
      );
      t.rotation.x = Math.PI * 0.5 + side * 0.39;
    }
  }
  beam("tile", 0, 2.87, 0, 6.02, 0.16, 0.18);
  beam("timber", -0.74, 1.51, 0, 0.21, 1.56, 0.48);
  for (let i = 0; i < 10; i++) {
    const ox = -2.4 + i * 0.22;
    const stone = add(
      MeshBuilder.CreateIcoSphere(
        "stone",
        { radius: 0.34, subdivisions: 2, flat: false },
        scene,
      ),
      i % 4 === 0 ? "limestone" : "moss",
      ox,
      0.24 + 0.09 * Math.sin(5 * i),
      -0.39,
    );
    stone.scaling.set(
      0.74 + 0.27 * Math.sin(i * 3.8),
      0.87 + 0.34 * Math.cos(i * 2.1),
      0.58,
    );
    stone.rotation.z = i * 1.41;
  }
  const post = add(
    MeshBuilder.CreateCylinder(
      "stump",
      {
        diameterTop: 0.42,
        diameterBottom: 0.54,
        height: 2.14,
        tessellation: 15,
      },
      scene,
    ),
    "bark",
    3.26,
    0.5,
    0,
  );
  post.rotation.z = 0.092;
  const wall = Mesh.MergeMeshes(parts, true, true)!;
  wall.name = "Old pass wall";
  const m = bind(new CustomMaterial("Limewash and clay", scene));
  m.Fragment_Custom_Diffuse(`
 #define REACH_RELATIVE
 vec3 posWS=vPositionW+mapOrigin;
 float idWS=floor(baseColor.r*16.+.5);
 vec2 reachRM=vec2(.8,0.);
 vec2 uvWS=projectRock(posWS,normalW)/max(.2,4.*baseColor.g);
 if(idWS==4.)uvWS=vec2(atan(normalW.x,-normalW.z)*.31831,posWS.y*.79);
 if(idWS==11.||idWS==2.)uvWS=(posWS.xy+vec2(.41,.54)*posWS.z)*1.07;
 if(idWS==7.&&posWS.y>${(y + 2.21).toFixed(3)})uvWS=uvWS.yx;

 uvWS=carve(uvWS,idWS,normalW,viewDirectionW,length(vPositionW),.013);
 float porous=baseColor.b;
 baseColor.rgb=hueAt(uvWS,idWS);
 float footWS=1.-smoothstep(${(y + 0.67).toFixed(3)},${(y + 1.4).toFixed(3)},posWS.y);
 baseColor.rgb*=1.-.2*footWS;
 finishSurface(baseColor.rgb,normalW,reachRM,uvWS,idWS,posWS,porous);
 `);
  wall.material = m;
  wall.hasVertexAlpha = false;
  wall.receiveShadows = true;
  wall.addLODLevel(160, null);
  shadow.addShadowCaster(wall);
  colliders.push({
    kind: "box",
    x,
    z,
    bottom: y - 1,
    top: y + 2.94,
    halfX: 2.75,
    halfZ: 0.45,
  });
  colliders.push({
    kind: "cylinder",
    x: x + 3.21,
    z,
    bottom: y - 0.1,
    top: y + 1.6,
    radius: 0.25,
  });
  const leaves = leafMaterial(scene);
  const cards = new Cards();
  for (let i = 0; i < 17; i++) {
    const u = -2.04 + 0.075 * i;
    cards.add(
      x + u,
      y + 2.21,
      z - 0.22 - 0.012 * (i % 4),
      0,
      -1,
      0.36 + 0.14 * Math.cos(i),
      -(0.62 + 0.55 * Math.cos(i * 0.64) + 0.24 * Math.sin(i * 2.7)),
      3,
    );
    cards.add(
      x + u,
      y + 0.35,
      z - 0.61,
      Math.sin(i) * 0.61,
      -1,
      0.31,
      0.38 + 0.22 * Math.sin(i * 4.6),
      2,
    );
  }
  cards.mount(scene, leaves, "Pass ferns");
  return leaves;
}
export function leafMaterial(scene: Scene) {
  const m = new CustomMaterial("Wall creeper", scene);
  m.backFaceCulling = false;
  m.transparencyMode = Material.MATERIAL_ALPHATEST;
  m.specularColor = Color3.Black();
  const tex = new Texture(
    surfaceURL("fronds.png"),
    scene,
    true,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  tex.hasAlpha = true;
  m.diffuseTexture = tex;
  m.alphaCutOff = 0;
  m.AddUniform("mapOrigin", "vec3", scene.activeCamera!.position)
    .AddUniform("weatherWS", "vec2", scene.metadata.library.weather).AddUniform("wetFlow","vec4",scene.metadata.library.wetFlow)
    .Fragment_Custom_Diffuse(
      `
 #define REACH_RELATIVE
 vec2 pixel=vDiffuseUV*vec2(512.,1536.);
 float rowWS=floor(pixel.y/256.);
 float lodWS=clamp(floor(log2(max(1.,max(length(dFdx(pixel)),length(dFdy(pixel)))))+.5),0.,5.);
 vec2 sizeWS=vec2(512.,1536.);
 float widthWS=256.*exp2(-lodWS);
 vec2 originWS=vec2(512.-2.*widthWS,256.*rowWS);
 vec2 localWS=fract(pixel/256.);
 vec4 maskWS=texture2D(diffuseSampler,(originWS+.5+localWS*(widthWS-1.))/sizeWS);
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
 if(maskWS.a<.47+.06*grain||smoothstep(28.,48.,length(vPositionW-vEyePosition.xyz))>grain)discard;
 baseColor.rgb=mix(maskWS.rgb*(.71+.40*localWS.y+.13*sin(vPositionW.x*11.+mapOrigin.x*11.))*(1.-.22*weatherWS.x),vec3(.85),weatherWS.y*smoothstep(wetFlow.x-60.,wetFlow.x+75.,vPositionW.y+mapOrigin.y)*.44*max(0.,normalW.y));
 normalW=normalize(normalW+vec3(.34*sin(localWS.x*6.28),.29,0.));
 `,
    )
    .Fragment_Before_Fog(`color.rgb+=baseColor.rgb*.08;`);
  return m;
}
export class Cards {
  positions: number[] = [];
  indices: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  add(
    x: number,
    y: number,
    z: number,
    nx: number,
    nz: number,
    width: number,
    rise: number,
    row: number,
  ) {
    const b = this.positions.length / 3;
    for (const j of [0, 1])
      for (const k of [-1, 1]) {
        this.positions.push(
          x + nz * width * 0.5 * k,
          y + rise * j,
          z - nx * width * 0.5 * k,
        );
        this.normals.push(nx, 0.1, nz);
        this.uvs.push(k === -1 ? 0.001 : 0.499, (row + 0.003 + j * 0.994) / 6);
      }
    this.indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  mount(scene: Scene, m: CustomMaterial, name: string) {
    if (!this.indices.length) return;
    const mesh = new Mesh(name, scene);
    const data = new VertexData();
    Object.assign(data, this);
    data.applyToMesh(mesh);
    mesh.material = m;
    mesh.receiveShadows = true;
    mesh.addLODLevel(56, null);
    return mesh;
  }
}
