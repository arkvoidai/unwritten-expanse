import {
  Mesh,
  Scene,
  VertexData,
  DynamicTexture,
  Material,
  Color3,
  StandardMaterial,
  ShadowGenerator,
  LoadAssetContainerAsync,
} from "../engine";
import { type Site, plans, modules } from "./sites";
import { compose, proxies, navigation, type Block } from "./kit";
import { ashlar } from "./stone";
import { ruinStone } from "../materials/ruins";
import { leafMaterial, Cards } from "../materials/Wayside";
import type { Space } from "../../sim/space";
import type { StreamingManager } from "../../sim/stream";

// Two orthographic projections of the surviving courses share one small cutout.
function silhouette(scene: Scene, s: Site, blocks: Block[]) {
  const tex = new DynamicTexture(s.id, { width: 256, height: 64 }, scene, true);
  const ctx = tex.getContext(),
    v = new VertexData(),
    mesh = new Mesh("Distant " + s.id, scene);
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [],
    uvs: number[] = [];
  for (const j of [0, 1]) {
    for (const b of blocks) {
      const c = Math.abs(Math.cos(b.yaw)),
        t = Math.abs(Math.sin(b.yaw));
      const width = j ? c * b.d + t * b.w : c * b.w + t * b.d;
      const x = j ? b.z - s.z : b.x - s.x;
      ctx.fillStyle = b.kind === 1 ? "#565651" : "#939389";
      ctx.fillRect(
        128 * j + 64 + 6 * (x - width / 2),
        58 - 6 * (b.y - s.y + b.h / 2),
        width * 6 + 0.3,
        b.h * 6 + 0.3,
      );
    }
    for (const y of [0, 1])
      for (const k of [-1, 1]) {
        positions.push(
          s.x + (1 - j) * 10.6667 * k,
          s.y - 1 + y * 10.6667,
          s.z + j * 10.6667 * k,
        );
        normals.push(0, 0.86, -0.5);
        uvs.push((j + 0.5 + 0.499 * k) / 2, y);
      }
    const a = j * 4;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  tex.hasAlpha = true;
  tex.update();
  const m = new StandardMaterial(s.id, scene);
  m.specularColor = Color3.Black();
  m.backFaceCulling = false;
  m.transparencyMode = Material.MATERIAL_ALPHATEST;
  m.diffuseTexture = tex;
  Object.assign(v, { positions, normals, indices, uvs }).applyToMesh(mesh);
  mesh.material = m;
  mesh.isPickable = false;
  return mesh;
}
function batch(
  scene: Scene,
  blocks: Block[],
  detail: boolean,
  m: Material,
  replacement?: VertexData,
) {
  const mesh = new Mesh(detail ? "Redacted ashlar" : "Redacted courses", scene);
  const geo = replacement ?? Object.assign(new VertexData(), ashlar(detail));
  geo.applyToMesh(mesh);
  const matrix = new Float32Array(blocks.length * 16),
    attributes = new Float32Array(blocks.length * 4);
  blocks.forEach((b, i) => {
    const c = Math.cos(b.yaw),
      t = Math.sin(b.yaw);
    matrix.set(
      [
        c * b.w,
        0,
        -t * b.w,
        0,
        b.lean * b.h * c,
        b.h,
        -b.lean * b.h * t,
        0,
        t * b.d,
        0,
        c * b.d,
        0,
        b.x,
        b.y,
        b.z,
        1,
      ],
      i * 16,
    );
    attributes.set([b.kind, b.tone, b.offset, 0], i * 4);
  });
  mesh.material = m;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  return {
    mesh,
    publish(age: number) {
      for (let i = 3; i < attributes.length; i += 4) attributes[i] = age;
      mesh.thinInstanceSetBuffer("matrix", matrix, 16);
      mesh.thinInstanceSetBuffer("stoneData", attributes, 4);
      mesh.thinInstanceRefreshBoundingInfo();
      return mesh;
    },
  };
}
async function overrides(scene: Scene) {
  const map = new Map<string, VertexData>();
  for (const name of modules) {
    const file = "./assets/ruins/" + name + ".glb";
    if (!__ASSETS__.includes(file)) continue;
    try {
      await import("@babylonjs/loaders/glTF");
      const bundle = await LoadAssetContainerAsync(file, scene);
      const first = bundle.meshes.find(
        (o) => o instanceof Mesh && o.getTotalVertices(),
      ) as Mesh | undefined;
      if (first && first.getTotalIndices() <= 15000)
        map.set(name, VertexData.ExtractFromMesh(first, true));
      bundle.dispose();
    } catch {
      console.warn("Using procedural ruin", name);
    }
  }
  return map;
}
export async function settlements(
  scene: Scene,
  manager: StreamingManager,
  space: Space,
  shadow: ShadowGenerator,
) {
  const assets = await overrides(scene);
  const sites = manager.cells
    .flatMap(
      (t) =>
        t.cell.stamps.filter((s) => s.id.startsWith("redacted-")) as Site[],
    )
    .sort((a, b) => Number(a.id.slice(9)) - Number(b.id.slice(9)));
  let material: ReturnType<typeof ruinStone> | undefined,
    foliage: ReturnType<typeof leafMaterial> | undefined;
  const active = new Map<string, () => Int16Array>();
  const poi = sites.map((s) => ({
    ...s,
    name: plans[s.plan].id,
    tags: plans[s.plan].tags,
  }));
  manager.buildings = (cell) => {
    const s = sites.find((p) => cell.buildings.includes(p.id));
    if (!s) return () => {};
    const { blocks, plants } = compose(s),
      solids = proxies(blocks);
    for (const h of solids) space.addCollider(h);
    let grid: Int16Array | undefined;
    active.set(s.id, () => (grid ??= navigation(s, solids)));
    const far = silhouette(scene, s, blocks);
    const built: Mesh[][] = [[], []];
    const ticket = manager.cells[cell.id];
    ticket.bytes += solids.length * 64 + blocks.length * 100 + 88000;
    let level = -1,
      disposed = false;
    const make = (l: number) => {
      const detail = l === 0,
        all = built[l];
      material ??= ruinStone(scene);
      const push = (list: Block[], replacement?: VertexData) => {
        if (!list.length) return;
        const mesh = batch(scene, list, detail, material!, replacement).publish(
          s.age * (0.5 + s.wet),
        );
        all.push(mesh);
        if (detail) shadow.addShadowCaster(mesh);
      };
      push(blocks.filter((b) => !assets.has(b.module)));
      for (const [name, data] of assets) {
        const list: Block[] = [];
        plans[s.plan].modules.forEach(([key, x, y, z, q], group) => {
          if (name === key)
            list.push({
              x: s.x + x,
              y: s.y + y,
              z: s.z + z,
              yaw: (q * Math.PI) / 2,
              w: 1,
              h: 1,
              d: 1,
              kind: 0,
              lean: 0,
              module: key,
              group,
              tone: 1,
              offset: 0,
            });
        });
        push(list, data);
      }
      if (detail) {
        const cards = new Cards();
        for (const p of plants)
          cards.add(
            p.x,
            p.y,
            p.z,
            -Math.sin(p.yaw),
            -Math.cos(p.yaw),
            p.width,
            p.rise,
            p.row,
          );
        const vines = cards.mount(
          scene,
          (foliage ??= leafMaterial(scene)),
          "Joint ferns",
        );
        if (vines) all.push(vines);
      }
      const bytes =
        blocks.length * 80 +
        all.reduce(
          (n, m) => n + m.getTotalVertices() * 32 + m.getTotalIndices() * 2,
          0,
        );
      manager.uploaded += bytes;
      ticket.bytes += bytes;
      if (ticket.stage === "active") manager.bytes += bytes;
    };
    const tick = () => {
      const p = scene.activeCamera!.position,
        d = Math.hypot(p.x - s.x, p.z - s.z);
      const next =
        d < (level === 0 ? 64 : 56) ? 0 : d < (level === 1 ? 157 : 150) ? 1 : 2;
      if (next === level) return;
      manager.queue.add(s.id, "buildings", s.x, s.z, () => {
        if (disposed) return;
        if (next < 2 && !built[next].length) make(next);
        far.setEnabled(next === 2);
        built.forEach((ms, i) => ms.forEach((m) => m.setEnabled(i === next)));
        level = next;
      });
    };
    const observer = scene.onBeforeRenderObservable.add(tick);
    tick();
    return () => {
      disposed = true;
      scene.onBeforeRenderObservable.remove(observer);
      active.delete(s.id);
      for (const h of solids) space.removeCollider(h);
      far.dispose(false, true);
      for (const list of built)
        for (const mesh of list) {
          shadow.removeShadowCaster(mesh);
          mesh.dispose();
        }
    };
  };
  return { poi, active };
}
