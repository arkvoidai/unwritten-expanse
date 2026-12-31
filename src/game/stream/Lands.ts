import {
  Mesh,
  Scene,
  StandardMaterial,
  VertexData,
  BoundingInfo,
  Vector3,
} from "@babylonjs/core";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import { payload, row, type Payload } from "../../sim/patch";
import type { Cell } from "../../sim/reach";
import type { Client, Ticket } from "../../sim/stream";
import type { Space, Solid } from "../../sim/space";
import { heights } from "../../sim/ecology";
import { tree } from "../../sim/botany";
import { Batch, meshFrom } from "../world/vegetation/Batch";
import { slicer } from "../slice";
import { Workers } from "./Workers";
const indices = new Uint16Array(32 * 32 * 6);
for (let j = 0; j < 32; j++)
  for (let i = 0; i < 32; i++) {
    const a = j * 33 + i;
    indices.set([a, a + 1, a + 33, a + 1, a + 34, a + 33], 6 * (i + j * 32));
  }
type Block = { mesh: Mesh; mask: Uint16Array };
type Bundle = {
  data?: Payload;
  mesh?: Mesh;
  batch?: Batch;
  key?: number;
  handles: Solid[];
};
function shape(
  scene: Scene,
  mat: StandardMaterial,
  data: Payload,
  name: string,
) {
  const m = new Mesh(name, scene),
    v = new VertexData();
  v.positions = data.p;
  v.colors = data.c;
  v.normals = data.n;
  v.indices = indices.slice();
  v.applyToMesh(m, true);
  m.hasVertexAlpha = false;
  m.material = mat;
  m.isPickable = false;
  return m;
}
export class Lands implements Client {
  blocks = new Map<number, Block>();
  pool: Mesh[] = [];
  trees = new Map<number, Batch[]>();
  tiles = new Map<number, Bundle>();
  workers: Workers;
  ground: CustomMaterial;
  indoor = false;
  constructor(
    private scene: Scene,
    private grid: Uint16Array,
    private space: Space,
    private leaves: CustomMaterial,
    private proxies: Map<number, Solid[]>,
  ) {
    this.workers = new Workers(grid);
    const m = (this.ground = new CustomMaterial("Weathered uplands", scene));
    m.specularColor.set(0.02, 0.02, 0.02);
    m
      .AddUniform("mapOrigin", "vec3", scene.activeCamera!.position)
      .AddUniform("groundTiles", "sampler2D", scene.metadata.groundAtlas)
      .Fragment_Definitions(`
 vec3 uplandSample(vec2 uv,vec2 cell){
 return textureGrad(groundTiles,(cell+.007+.986*fract(uv))*.5,dFdx(uv)*.493,dFdy(uv)*.493).rgb;
 }`).Fragment_Custom_Diffuse(`
 #define REACH_RELATIVE
 vec3 stonePoint=vPositionW+mapOrigin;
 float range=length(vPositionW);
 vec3 weight=pow(abs(normalW),vec3(4.));
 weight/=max(.01,dot(weight,vec3(1.)));
 vec3 cliff=weight.x*uplandSample(stonePoint.zy*.19,vec2(0.,1.))+weight.z*uplandSample(stonePoint.xy*.19,vec2(0.,1.))+weight.y*uplandSample(stonePoint.xz*.24,vec2(0.,1.));
 vec3 grass=uplandSample(stonePoint.xz*.58,vec2(0.));
 float bare=smoothstep(.08,.53,1.-normalW.y+stonePoint.y*.00032);
 vec3 surface=mix(grass,cliff,bare);
 baseColor.rgb=mix(baseColor.rgb,surface,.82*(1.-smoothstep(20.,220.,range))*(1.-smoothstep(800.,1100.,stonePoint.y)));
 float ridge=sin(stonePoint.y*1.8+.54*sin(stonePoint.x*.37)+sin(stonePoint.z*.65));
 float grit=fract(sin(dot(floor(stonePoint*12.),vec3(9.27,17.61,3.9)))*891.);
 baseColor.rgb*=1.+(.044*ridge+.14*(grit-.5))*(1.-smoothstep(10.,85.,range));
 `);
  }
  setIndoor(value: boolean) {
    if (this.indoor === value) return;
    this.indoor = value;
    for (const b of this.tiles.values())
      if (b.batch && b.mesh?.isEnabled()) {
        if (value) b.batch.mesh.setEnabled(false);
        else b.batch.publish();
      }
  }
  async far() {
    const pause = slicer();
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        if (i >= 2 && i < 6 && j >= 2 && j < 6) continue;
        const a = payload();
        for (let k = 0; k < 33; k++)
          row(a, this.grid, i * 1024 - 4096, j * 1024 - 4096, k, 32);
        const mesh = shape(this.scene, this.ground, a, "Outer survey");
        mesh.freezeWorldMatrix();
        this.blocks.set(i + 8 * j, { mesh, mask: indices.slice() });
        await pause();
      }
  }
  // Cut a hole only once the replacement is ready. The old surface stays
  // resident during every asynchronous build, including a teleported view.
  mask(c: Cell, hide: boolean) {
    const i = c.id % 32,
      j = c.id >> 5,
      b = this.blocks.get((i >> 2) + (j >> 2) * 8)!;
    for (let k = 0; k < 8; k++) {
      const start = (((j % 4) * 8 + k) * 32 + (i % 4) * 8) * 6;
      if (hide) b.mask.fill(0, start, start + 48);
      else b.mask.set(indices.subarray(start, start + 48), start);
    }
    b.mesh.updateIndices(b.mask);
  }
  request(t: Ticket, ready: () => void) {
    const c = t.cell,
      b: Bundle = { handles: [] };
    this.tiles.set(c.id, b);
    if (!c.biome) {
      b.handles = this.proxies.get(c.id) ?? [];
      t.bytes = b.handles.length * 64;
      ready();
      return;
    }
    this.workers.submit({
      cell: c,
      done: (a) => {
        b.data = a;
        ready();
      },
    });
  }
  build(t: Ticket) {
    const b = this.tiles.get(t.cell.id)!,
      a = b.data;
    if (!a) return;
    const k = (b.key = [0, 1, 2, 2, 4, 0, 1][t.cell.biome]);
    if (!a.count) return;
    const pool = this.trees.get(k) ?? [];
    this.trees.set(k, pool);
    const batch = (b.batch =
      pool.pop() ??
      new Batch(
        meshFrom(this.scene, "Upland grove", tree(k, 0, 2), this.leaves),
        96,
        k,
      ));
    batch.count = 0;
    for (let i = 0; i < a.count; i++) {
      const [x, y, z, s, yaw] = a.trees.subarray(i * 5, i * 5 + 5);
      batch.push(x, y - 0.3, z, s, yaw, 0, 0.8 + 0.18 * s, -1, 560);
      b.handles.push({
        kind: "cylinder",
        x,
        z,
        bottom: y - 1,
        top: y + heights[k] * s,
        radius: 0.25 * s,
      });
    }
    batch.mesh.alwaysSelectAsActiveMesh = false;
    batch.mesh.setBoundingInfo(
      new BoundingInfo(
        new Vector3(t.cell.x - 14, 0, t.cell.z - 14),
        new Vector3(t.cell.x + 270, 2000, t.cell.z + 270),
      ),
    );
  }
  upload(t: Ticket) {
    const b = this.tiles.get(t.cell.id)!,
      a = b.data;
    if (!a) return 0;
    const old = this.pool.pop();
    const mesh = (b.mesh = old ?? shape(this.scene, this.ground, a, "Upland"));
    mesh.receiveShadows = true;
    if (old) {
      mesh.updateVerticesData("position", a.p, true);
      mesh.updateVerticesData("normal", a.n);
      mesh.updateVerticesData("color", a.c);
    }
    mesh.setEnabled(false);
    t.bytes =
      a.p.byteLength +
      a.n.byteLength +
      a.c.byteLength +
      indices.byteLength +
      (b.batch ? 96 * 80 : 0) +
      b.handles.length * 64;
    b.data = undefined;
    return (
      a.p.byteLength +
      a.n.byteLength +
      a.c.byteLength +
      (old ? 0 : indices.byteLength) +
      indices.byteLength +
      a.count * 80
    );
  }
  register(t: Ticket) {
    const b = this.tiles.get(t.cell.id)!;
    for (const h of b.handles) this.space.addCollider(h);
    if (b.mesh) {
      this.mask(t.cell, true);
      b.mesh.setEnabled(true);
      if (!this.indoor) b.batch?.publish();
    }
  }
  release(t: Ticket) {
    this.workers.cancel(t.cell.id);
    const b = this.tiles.get(t.cell.id);
    if (!b) return;
    if (b.mesh) {
      this.mask(t.cell, false);
      b.mesh.setEnabled(false);
      if (this.pool.length < 12) this.pool.push(b.mesh);
      else b.mesh.dispose();
    }
    if (b.batch) {
      b.batch.mesh.setEnabled(false);
      const pool = this.trees.get(b.key!)!;
      if (pool.length < 5) pool.push(b.batch);
      else b.batch.mesh.dispose();
    }
    for (const h of b.handles) this.space.removeCollider(h);
    this.tiles.delete(t.cell.id);
  }
}
