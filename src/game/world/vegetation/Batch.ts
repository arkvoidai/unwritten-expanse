import {
  Scene,
  Mesh,
  VertexData,
  Material,
  LoadAssetContainerAsync,
} from "@babylonjs/core";
import { reserve } from "../../debug/memory";
import { Shape } from "../../../sim/botany";
export async function replacements(scene: Scene) {
  const meshes = new Map<string, Mesh>();
  const manifest = __ASSETS__.find((f) =>
    f.endsWith("/vegetation/manifest.json"),
  );
  if (manifest) {
    await import("@babylonjs/loaders/glTF");
    const files: string[] = await (await fetch(manifest)).json();
    for (const file of files) {
      const asset = await LoadAssetContainerAsync(
        "./assets/vegetation/" + file,
        scene,
      );
      for (const m of asset.meshes)
        if (m instanceof Mesh && m.getTotalVertices()) meshes.set(m.name, m);
    }
  }
  return meshes;
}
export function meshFrom(
  scene: Scene,
  name: string,
  shape: Shape,
  material: Material,
  override?: Mesh,
) {
  const mesh = new Mesh(name, scene);
  const data = override
    ? VertexData.ExtractFromMesh(override)
    : new VertexData();
  if (!override) Object.assign(data, shape);
  if (!data.colors)
    data.colors = new Float32Array((data.positions!.length / 3) * 4).fill(1);
  data.applyToMesh(mesh);
  mesh.material = material;
  mesh.hasVertexAlpha = false;
  return mesh;
}
export class Batch {
  matrices: Float32Array;
  info: Float32Array;
  count = 0;
  triangles: number;
  constructor(
    readonly mesh: Mesh,
    readonly cap: number,
    readonly kind: number,
  ) {
    this.cap = cap = Math.ceil(cap);
    this.matrices = new Float32Array(cap * 16);
    this.info = new Float32Array(cap * 4);
    mesh.thinInstanceSetBuffer("matrix", this.matrices, 16, false);
    mesh.thinInstanceSetBuffer("plantInfo", this.info, 4, false);
    reserve(
      mesh.getVertexBuffer("world0")!.getWrapperBuffer(),
      this.matrices.byteLength,
    );
    reserve(
      mesh.getVertexBuffer("plantInfo")!.getWrapperBuffer(),
      this.info.byteLength,
    );
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.setEnabled(false);
    this.triangles = mesh.getTotalIndices() / 3;
  }
  push(
    x: number,
    y: number,
    z: number,
    size: number,
    a: number,
    lean: number,
    tone: number,
    from: number,
    to: number,
  ) {
    if (this.count === this.cap) return false;
    const n = this.count++,
      j = n * 16,
      m = this.matrices,
      c = size * Math.cos(a),
      s = size * Math.sin(a);
    m[j] = c;
    m[j + 2] = -s;
    m[j + 4] = size * lean;
    m[j + 5] = size;
    m[j + 8] = s;
    m[j + 10] = c;
    m[j + 12] = x;
    m[j + 13] = y;
    m[j + 14] = z;
    m[j + 15] = 1;
    if (this.kind === 10) {
      m[j] = 0;
      m[j + 1] = size;
      m[j + 4] = size * 0.42;
      m[j + 5] = 0;
      m[j + 12] = x - 1.68 * size;
      m[j + 13] = y + 0.17 * size;
    }
    const q = this.info;
    q[n * 4] = from;
    q[n * 4 + 1] = to;
    q[n * 4 + 2] = tone;
    q[n * 4 + 3] = this.kind;
    return true;
  }
  publish() {
    const m = this.mesh;
    m.setEnabled(this.count > 0);
    m.thinInstanceCount = this.count;
    if (this.count) {
      m.thinInstancePartialBufferUpdate("matrix", this.count, 0);
      m.thinInstancePartialBufferUpdate("plantInfo", this.count, 0);
    }
  }
}
