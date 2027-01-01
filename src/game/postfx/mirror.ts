import { MirrorTexture } from "@babylonjs/core/Materials/Textures/mirrorTexture";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import type { AbstractMesh, Scene, StandardMaterial } from "../engine";
// One small horizontal receiver. A caller supplies the candidate set, never
// the whole scene. Babylon mirrors the view and installs the clip plane.
export function smallMirror(
  scene: Scene,
  surface: AbstractMesh,
  material: StandardMaterial,
  y: number,
  objects: AbstractMesh[],
) {
  const target = new MirrorTexture("Polished stone", 256, scene, false);
  target.mirrorPlane = new Plane(0, -1, 0, y);
  target.refreshRate = 4;
  const previous = material.reflectionTexture;
  const list: AbstractMesh[] = (target.renderList = []);
  const watcher = scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera!;
    const centre = surface.getBoundingInfo().boundingSphere;
    const active =
      scene.metadata.device.adapt.group === 0 &&
      centre.radiusWorld < 12 &&
      surface.isEnabled() &&
      surface.isVisible &&
      camera.isInFrustum(surface) &&
      camera.position.subtract(centre.centerWorld).lengthSquared() < 900;
    list.length = 0;
    let vertices = 0;
    if (active)
      for (const m of objects) {
        if (
          m === surface ||
          !m.isEnabled() ||
          !m.isVisible ||
          m.material === material ||
          m.hasThinInstances
        )
          continue;
        const count = m.getTotalIndices();
        if (vertices + count > 90000) continue;
        vertices += count;
        list.push(m);
        if (list.length === 16) break;
      }
    material.reflectionTexture = list.length ? target : previous;
  });
  return () => {
    scene.onBeforeRenderObservable.remove(watcher);
    material.reflectionTexture = previous;
    target.dispose();
  };
}
