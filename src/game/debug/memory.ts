import type { Scene } from "@babylonjs/core";
export function textureBytes(t: {
  width: number;
  height: number;
  depth: number;
  isCube: boolean;
  generateMipMaps: boolean;
  samples: number;
  type: number;
}) {
  return Math.ceil(
    t.width *
      t.height *
      Math.max(1, t.depth || 1) *
      (t.isCube ? 6 : 1) *
      (t.generateMipMaps ? 4 / 3 : 1) *
      Math.max(1, t.samples || 1) *
      (t.type === 1 ? 16 : t.type === 2 ? 8 : 4),
  );
}
// Partial writes change Babylon's retained CPU view without resizing GPU storage.
const reserved = new WeakMap<object, number>();
export function reserve(buffer: object, bytes: number) {
  reserved.set(buffer, bytes);
}
export function memory(s: Scene) {
  const buffers = new Set<object>();
  let geometry = 0,
    animation = 0;
  for (const g of s.geometries) {
    for (const v of Object.values(g.getVertexBuffers() ?? {})) {
      const b = v.getWrapperBuffer();
      if (!buffers.has(b)) {
        buffers.add(b);
        const data = b.getData();
        geometry += Array.isArray(data)
          ? data.length * 4
          : (reserved.get(b) ??
            data?.byteLength ??
            b.getBuffer()?.capacity ??
            0);
      }
    }
    geometry += 4 * (g.getIndices()?.length ?? 0);
  }
  for (const m of s.meshes)
    for (const kind of ["world0", "plantInfo"]) {
      const b = m.getVertexBuffer(kind)?.getWrapperBuffer();
      if (b && !buffers.has(b)) {
        buffers.add(b);
        const data = b.getData();
        geometry += Array.isArray(data)
          ? data.length * 4
          : (reserved.get(b) ??
            data?.byteLength ??
            b.getBuffer()?.capacity ??
            0);
      }
    }
  for (const sk of s.skeletons) animation += sk.bones.length * 64 * 6;
  for (const a of s.animationGroups)
    for (const t of a.targetedAnimations)
      animation += t.animation.getKeys().length * 64;
  const tex = s.getEngine().getLoadedTexturesCache();
  return {
    geometry,
    animation,
    textures: tex.reduce((n, t) => n + textureBytes(t), 0),
    audio: 0,
    meshes: s.meshes.length,
    images: tex.length,
    chunks: s.meshes.filter((m) => m.name === "Reach" && m.isEnabled()).length,
  };
}
