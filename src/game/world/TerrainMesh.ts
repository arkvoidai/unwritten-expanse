import { Mesh, Scene, Vector2 } from "@babylonjs/core";
import { Heightfield, spawn, Survey } from "../../sim/height";
import { cells as N, parentY, selectTiles, Tile } from "../../sim/lod";
import { stoneAndGrass } from "./TerrainMaterial";
const row = N + 1,
  grid = row * row,
  count = grid + 4 * row;
const indices: number[] = [],
  rim: number[] = [];
for (let j = 1; j <= N; j++)
  for (let i = 1; i <= N; i++) {
    const k = j * row + i;
    indices.push(k - row - 1, k - row, k, k - row - 1, k, k - 1);
  }
for (let side = 0; side < 4; side++)
  for (let i = 0; i <= N; i++) {
    const a = [i, N + i * row, grid - 1 - i, (N - i) * row][side],
      k = grid + rim.length;
    if (i) indices.push(rim.at(-1)!, a, k, k, k - 1, rim.at(-1)!);
    rim.push(a);
  }
class Patch {
  p = new Float32Array(count * 3);
  m = new Float32Array(count * 2);
  mesh: Mesh;
  constructor(scene: Scene) {
    const mesh = (this.mesh = new Mesh("Reach", scene));
    const normals = new Float32Array(count * 3);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    mesh.setVerticesData("position", this.p, true, 3);
    mesh.setVerticesData("normal", normals, false, 3);
    mesh.setVerticesData("lodData", this.m, true, 2);
    mesh.setIndices(indices);
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
  }
  *fill(h: Heightfield, t: Tile) {
    const { p, m, mesh } = this,
      s = t.w / N;
    for (let j = 0; j <= N; j++) {
      if (j > 0 && j % 12 === 0) yield 0;
      for (let i = 0; i <= N; i++) {
        const x = t.x + i * s,
          z = t.z + j * s,
          y = h.at(x, z),
          k = j * row + i;
        p[3 * k] = x;
        p[3 * k + 1] = y;
        p[3 * k + 2] = z;
        m[2 * k] = s === 16 ? y : parentY(h, x, z, i, j, s, y);
        m[2 * k + 1] = t.w;
      }
    }
    for (let i = 0; i < rim.length; i++) {
      const k = grid + i,
        a = rim[i];
      p[k * 3] = p[a * 3];
      p[k * 3 + 1] = p[a * 3 + 1] - s * 2;
      p[k * 3 + 2] = p[a * 3 + 2];
      m[k * 2] = m[a * 2] - s * 2;
      m[k * 2 + 1] = t.w;
    }
    mesh.updateVerticesData("position", p, true);
    mesh.updateVerticesData("lodData", m);
    mesh.setEnabled(true);
  }
}
export async function terrain(
  scene: Scene,
  h: Heightfield,
  survey: Survey,
  progress: (n: number) => void,
) {
  const focus = new Vector2(0, spawn),
    factor = scene.metadata.device.config.terrain;
  const material = await stoneAndGrass(scene, survey, focus, factor);
  progress(56);
  const active = new Map<number, Patch>(),
    pool: Patch[] = [];
  let lastX = Infinity,
    lastZ = Infinity;
  function* swap(x: number, z: number) {
    focus.set(x, z);
    // All split planes are multiples of 32 m. Revisit at plane crossings.
    const a = Math.floor(x / N),
      b = Math.floor(z / N);
    if (a === lastX && b === lastZ) return;
    lastX = a;
    lastZ = b;
    // Use the interior to disambiguate a spawn exactly on a split plane.
    const tiles = selectTiles((a + 0.5) * N, (b + 0.5) * N, factor);
    const pending = new Map<number, Patch>();
    for (const [key, t] of tiles) {
      if (active.has(key)) continue;
      const patch = pool.pop() ?? new Patch(scene);
      patch.mesh.material = material;
      patch.mesh.setEnabled(false);
      yield* patch.fill(h, t);
      patch.mesh.setEnabled(false);
      pending.set(key, patch);
      yield patch.p.byteLength + patch.m.byteLength;
    }
    // Keep old LOD coverage intact until all its replacements are uploaded.
    for (const [key, p] of active)
      if (!tiles.has(key)) {
        active.delete(key);
        p.mesh.setEnabled(false);
        pool.push(p);
      }
    for (const [key, p] of pending) {
      active.set(key, p);
      p.mesh.setEnabled(true);
    }
    while (pool.length > 36) {
      pool.pop()!.mesh.dispose();
      yield 0;
    }
  }
  let pending: ReturnType<typeof swap> | undefined;
  function advance(x: number, z: number) {
    focus.set(x, z);
    if (!pending && Math.floor(x / N) === lastX && Math.floor(z / N) === lastZ)
      return -1;
    pending ??= swap(x, z);
    const out = pending.next();
    if (out.done) {
      pending = undefined;
      return 0;
    }
    return out.value;
  }
  // Explicit camera cuts in rendering tests can drain the same queue.
  function update(x: number, z: number) {
    while (advance(x, z) >= 0) {}
  }
  update(0, spawn);
  return Object.assign(update, { advance });
}
