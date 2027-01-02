import { Scene, Mesh, ShaderMaterial, Vector3, VertexData } from "../engine";
import { random } from "../../sim/relief";
import type { Heightfield } from "../../sim/height";
import { canStrike, flash, thunderDelay } from "./Director";
// Rebuild just once per strike. The ribbon width is in view space.
export class Lightning {
  private mesh: Mesh;
  private material: ShaderMaterial;
  private elapsed = 30;
  private next = 0;
  private pending = -1;
  private distance = 0;
  private rng = random(1781);
  private age = 1;
  brightness = 0;
  constructor(
    readonly scene: Scene,
    readonly h: Heightfield,
    readonly thunder: (distance: number) => void,
  ) {
    const mesh = (this.mesh = new Mesh("Forked lightning", scene));
    this.material = new ShaderMaterial(
      "Discharge",
      scene,
      {
        vertexSource: `precision highp float;
 attribute vec3 position;attribute vec2 uv;uniform mat4 worldView,projection;
 void main(){vec4 p=worldView*vec4(position,1.);p.x+=uv.x*max(.36,p.z*.0012)*uv.y;gl_Position=projection*p;}`,
        fragmentSource: `precision highp float;uniform float pulse;
 void main(){gl_FragColor=vec4(.74,.82,1.,pulse);}`,
      },
      {
        attributes: ["position", "uv"],
        uniforms: ["worldView", "projection", "pulse"],
        needAlphaBlending: true,
      },
    );
    mesh.material = this.material;
    this.material.backFaceCulling = false;
    this.material.disableDepthWrite = true;
    mesh.isPickable = false;
    mesh.setEnabled(false);
  }
  private trace() {
    const c = this.scene.activeCamera!,
      rng = this.rng,
      d = 300 + rng() * 500;
    const aim = c.getWorldMatrix().m,
      theta = Math.atan2(aim[8], aim[10]) + (rng() - 0.5) * 0.9;
    const x = c.position.x + d * Math.sin(theta),
      z = c.position.z + d * Math.cos(theta);
    const ground = new Vector3(x, this.h.at(x, z), z);
    const positions: number[] = [],
      indices: number[] = [],
      uvs: number[] = [];
    const fork = (p: Vector3, n: number, w: number) => {
      let k = positions.length / 3;
      for (let i = 0; i <= n; i++, k += 2) {
        for (const sign of [-1, 1]) {
          positions.push(p.x, p.y, p.z);
          uvs.push(sign, w);
        }
        if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
        if (w === 1 && i % 7 === 4 && i < 28) {
          fork(p.clone(), 7, 0.45);
          k = positions.length / 3 - 2;
          // Resume the trunk at a duplicate joint after the branch.
          for (const sign of [-1, 1]) {
            positions.push(p.x, p.y, p.z);
            uvs.push(sign, w);
          }
          k += 2;
        }
        p.x += (rng() - 0.5) * 26;
        p.z += (rng() - 0.5) * 23;
        p.y += w === 1 ? 31 : -13;
      }
    };
    fork(ground.clone(), 36, 1);
    Object.assign(new VertexData(), { positions, indices, uvs }).applyToMesh(
      this.mesh,
    );
    this.distance = Vector3.Distance(c.position, ground);
    this.pending = thunderDelay(this.distance);
  }
  update(dt: number, probability: number, reduced: boolean, inside: number) {
    this.elapsed += dt;
    this.age += dt;
    if (this.pending >= 0 && (this.pending -= dt) <= 0) {
      this.thunder(this.distance);
      this.pending = -1;
    }
    if (probability > 0.02 && this.next === 0) this.next = 1 + this.rng() * 2;
    if (probability <= 0.02) this.next = 0;
    else if ((this.next -= dt) <= 0 && canStrike(this.elapsed)) {
      this.trace();
      this.elapsed = this.age = 0;
      this.next = 18 + this.rng() / probability;
    }
    this.brightness = flash(this.age, reduced) * (1 - 0.8 * inside);
    this.mesh.setEnabled(this.brightness > 0.0001);
    this.material.setFloat("pulse", Math.min(0.94, this.brightness * 3.7));
  }
}
