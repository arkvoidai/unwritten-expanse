import {
  Scene,
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
} from "@babylonjs/core";
import { Ground } from "../../sim/motion";
// A short-range penumbra bridges the sub-texel detail under the feet.
export function contact(scene: Scene, g: Ground) {
  const plane = MeshBuilder.CreateGround(
    "contact",
    { width: 1.32, height: 1.32, subdivisions: 14, updatable: true },
    scene,
  );
  const positions = plane.getVerticesData("position")!,
    colors = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      z = positions[i + 2];
    colors.push(0, 0, 0, Math.exp(-12 * (x * x + z * z)));
  }
  plane.setVerticesData("color", colors);
  plane.hasVertexAlpha = true;
  const mat = new StandardMaterial("occlusion", scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.Black();
  mat.zOffset = -2;
  plane.material = mat;
  return (p: Vector3) => {
    plane.position.copyFrom(p);
    mat.alpha = 0.78 * Math.max(0, 1 - (p.y - g(p.x, p.z)));
    for (let i = 0; i < positions.length; i += 3)
      positions[i + 1] =
        g(p.x + positions[i], p.z + positions[i + 2]) - p.y + 0.012;
    plane.updateVerticesData("position", positions);
  };
}
