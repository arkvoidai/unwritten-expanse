import { FreeCamera, Scene, Vector3 } from "@babylonjs/core";
import { angle, CharacterController, Intent } from "../../sim/motion";
import { Boom } from "../../sim/orbit";
import { clamp } from "../../sim/height";
import { M } from "../config/movement";
type Mode = { yaw: number; pitch: number; distance: number };
export class CameraRig {
  camera: FreeCamera;
  boom = new Boom();
  modes: Mode[] = [];
  yaw = 0;
  pitch = 0.089;
  lastLook = 0;
  eye = NaN;
  shift = M.shoulder;
  impact = 0;
  constructor(scene: Scene) {
    this.camera = new FreeCamera("orbit", Vector3.Zero(), scene);
    this.camera.minZ = 0.06;
    this.camera.maxZ = 57000;
    this.camera.fov = M.fov;
  }
  look(i: Intent) {
    if (!i.lookX && !i.lookY) return;
    this.yaw += i.lookX;
    this.pitch = clamp(this.pitch + i.lookY, -0.35, 1.17);
    this.lastLook = performance.now();
  }
  update(
    player: CharacterController,
    p: Vector3,
    dt: number,
    forward: boolean,
  ) {
    const delta = angle(this.yaw, player.heading);
    if (
      forward &&
      player.speed > 3 &&
      Math.abs(delta) < 1.3 &&
      performance.now() - this.lastLook > M.returnDelay
    )
      this.yaw += delta * (1 - Math.exp(-dt * M.recenter));
    const mode = this.modes.at(-1),
      yaw = mode?.yaw ?? this.yaw,
      pitch = mode?.pitch ?? this.pitch;
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      d = mode?.distance ?? M.distance,
      l = d * Math.cos(pitch);
    const k = 1 - Math.exp(-dt * 6),
      v = clamp(player.speed / M.sprint);
    this.shift += (M.shoulder + M.shift * v - this.shift) * k;
    this.camera.fov += (M.fov + v * v * M.widen - this.camera.fov) * k;
    const target = p.y + M.eye + player.immersion * 0.36;
    this.eye = isNaN(this.eye)
      ? target
      : this.eye + (target - this.eye) * (1 - Math.exp(-dt * M.follow));
    this.impact *= Math.exp(-dt * 10);
    const y =
      Math.max(target - 0.3, this.eye) +
      this.impact * Math.sin(performance.now() * 0.06);
    const b = this.boom;
    b.cast(
      player.ground,
      player.space,
      p.x,
      y,
      p.z,
      -s * l + c * this.shift,
      d * Math.sin(pitch),
      -c * l - s * this.shift,
      dt,
    );
    this.camera.position.set(b.x, b.y, b.z);
    this.camera.rotation.set(pitch, yaw, 0);
  }
}
