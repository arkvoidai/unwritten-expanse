import {
  Scene,
  TransformNode,
  ShadowGenerator,
  Quaternion,
  Vector3,
} from "@babylonjs/core";
import { hemp } from "./Hemp";
import { Animator, Strand, solve } from "../../sim/animation";
import { CharacterController, angle } from "../../sim/motion";
import { clamp } from "../../sim/height";
import { M } from "../config/movement";
import { HeroLoader } from "../assets/HeroLoader";
export function character(scene: Scene, shadow: ShadowGenerator) {
  const root = new TransformNode("Blank-born", scene),
    anim = new Animator(),
    loader = new HeroLoader();
  const { mesh, rig, bones, mat } = hemp(scene, shadow);
  mesh.parent = root;
  const pose: Record<string, Quaternion> = {},
    offsets: typeof pose = {};
  for (const b of rig.bones) {
    pose[b.name] = Quaternion.Identity();
    offsets[b.name] = Quaternion.Identity();
  }
  const set = (bone: string, x: number, y = 0, z = 0) =>
    Quaternion.FromEulerAnglesToRef(x, y, z, pose[bone]);
  const stats = (scene.metadata.hero = {
    anim,
    loader,
    bones: rig.bones.length,
    triangles: mesh.getTotalIndices() / 3,
    ms: 0,
    bytes: mesh.getTotalVertices() * 18 * 4 + mesh.getTotalIndices() * 2,
  });
  let external:
    | ((p: typeof pose, offsets: typeof pose, pelvis: number) => void)
    | undefined;
  if (__ASSETS__.includes("./assets/characters/hero.glb")) {
    loader
      .load(scene, shadow, root, anim)
      .then((fn) => {
        external = fn;
        mesh.setEnabled(false);
        loader.status = loader.status.replace("Loading", "Imported");
      })
      .catch((e) => (loader.status = "Stand-in · " + String(e).slice(0, 50)));
  }
  let pelvis = 0,
    previous = 0,
    lastAir = false,
    fall = 0,
    time = 0;
  const tips = [new Strand(), new Strand(), new Strand(), new Strand()];
  const feet = [
    { y: 0, z: 0, lift: 0, pitch: 0, roll: 0 },
    { y: 0, z: 0, lift: 0, pitch: 0, roll: 0 },
  ];
  function update(
    p: CharacterController,
    dt: number,
    yaw: number,
    pitch: number,
  ) {
    const start = performance.now(),
      speed = p.speed,
      turn = angle(previous, p.facing),
      look = clamp(angle(p.facing, yaw), -0.86, 0.86);
    previous = p.facing;
    time += dt;
    if (lastAir && !p.air) fall = Math.max(0.1, p.landed, p.peak - p.y);
    else fall = Math.max(0, fall - 6 * dt);
    anim.update(
      dt,
      speed,
      p.air,
      p.vy,
      p.state === "swimming",
      lastAir && !p.air ? fall : 0,
      turn,
    );
    lastAir = p.air;
    const w = anim.weights,
      swim = w.swim,
      air = w.jump + w.fall,
      motion = w.walk + w.run + w.sprint;
    const phase = anim.phase % 1,
      stride =
        1.28 + 1.06 * clamp((speed - 2) / 4) + 0.53 * clamp((speed - 6) / 2.5);
    const sin = Math.sin(p.facing),
      cos = Math.cos(p.facing);
    const near =
      Vector3.DistanceSquared(scene.activeCamera!.position, root.position) <
      scene.metadata.device.config.ik ** 2;
    const direction = angle(p.facing, Math.atan2(p.vx, p.vz));
    anim.setParam("forward", speed * Math.cos(direction));
    anim.setParam("strafe", speed * Math.sin(direction));
    let floor = 0.06;
    for (let j = 0; j < 2; j++) {
      const side = j * 2 - 1,
        f = feet[j],
        t = (phase + j * 0.5) % 1,
        stance = 0.5 - 0.19 * (w.run + w.sprint);
      const swing = clamp((t - stance) / (1 - stance));
      f.z =
        stride *
        stance *
        (t < stance
          ? 0.5 - t / stance
          : -0.5 + 0.5 - 0.5 * Math.cos(Math.PI * swing)) *
        motion *
        Math.cos(direction);
      f.lift =
        Math.sin(swing * Math.PI) *
        (0.11 + 0.16 * w.run + 0.21 * w.sprint) *
        motion;
      const x = p.x + cos * side * 0.101 + sin * f.z,
        z = p.z - sin * side * 0.101 + cos * f.z;
      f.y = f.pitch = f.roll = 0;
      if (near && !p.air && p.immersion < 0.1) {
        const h = p.ground;
        f.y = clamp(h(x, z) - h(p.x, p.z), -0.18, 0.18);
        const dx = (h(x + 0.1, z) - h(x - 0.1, z)) * 5,
          dz = (h(x, z + 0.1) - h(x, z - 0.1)) * 5;
        f.pitch = -clamp(Math.atan(dx * sin + dz * cos), -0.58, 0.58);
        f.roll = clamp(Math.atan(dx * cos - dz * sin), -0.48, 0.48);
      }
      floor = Math.min(floor, f.y + f.lift - Math.min(0.14, f.z * f.z * 0.66));
    }
    const dip = clamp(
      floor - 0.008 - M.squash * w.land * clamp(0.4 + fall * 0.2),
      -0.175,
      0.05,
    );
    pelvis += (dip - pelvis) * (1 - Math.exp(-dt * 24));
    bones.hips.position = new Vector3(0, 0.88 + pelvis, 0);
    const breath = 0.017 * Math.sin(time * 2.6),
      lean = M.lean * clamp(speed / M.sprint) + 0.18 * w.stop + 0.25 * swim;
    set("spine", breath + lean, look * 0.24, -clamp(turn * 0.47, -0.15, 0.15));
    set("neck", -lean * 0.55, look * 0.15);
    set("head", clamp(pitch * 0.23, -0.16, 0.19) - lean * 0.38, look * 0.58);
    set("tie", 0.08 + tips[0].step(dt, speed * 0.44, -0.14) * 0.4);
    set(
      "hem",
      0.06 +
        tips[1].step(dt, speed * 0.5 + 0.6 * Math.sin(time * 5), -0.15) * 0.55,
    );
    for (let j = 0; j < 2; j++) {
      const s = j * 2 - 1,
        key = s < 0 ? "L" : "R",
        f = feet[j];
      const { hip, knee } = solve(0.797 + pelvis - f.y - f.lift, f.z);
      const bend =
        hip * (1 - air - swim) +
        air * (-0.5 + s * 0.34) +
        swim * Math.sin(phase * 6.28) * s * 0.52;
      const flex =
        knee * (1 - air - swim) + air * (0.77 + s * 0.25) + swim * 0.48;
      set("thigh" + key, bend, 0, -Math.sin(direction) * motion * 0.12);
      set("shin" + key, flex);
      set("foot" + key, clamp(f.pitch - bend - flex, -0.78, 0.86), 0, f.roll);
      const arm =
        0.16 + s * Math.cos((phase - 0.18) * Math.PI * 2) * motion * 0.67;
      set(
        "arm" + key,
        arm + swim * Math.cos(time * 4) * s,
        0,
        s * (0.045 + 0.36 * air + 0.87 * swim),
      );
      set("forearm" + key, -0.25 - 0.53 * (w.run + w.sprint) - 0.23 * air);
      set("sleeve" + key, tips[2 + j].step(dt, arm * 5, 0.14) * 0.35);
      set("eye" + key, 0, look * 0.18);
    }
    for (const [layer, a] of anim.actions) {
      const k = a.weight * (layer === "additive" ? 0.35 : 1);
      for (const b of a.mask ?? ["armR", "forearmR"]) {
        if (!pose[b]) continue;
        const q = Quaternion.RotationAxis(
          Vector3.Right(),
          -1.3 * Math.sin((Math.PI * a.time) / a.duration),
        );
        Quaternion.SlerpToRef(
          pose[b],
          layer === "additive" ? pose[b].multiply(q) : q,
          k,
          pose[b],
        );
      }
    }
    if (external) {
      for (const key of ["head", "neck", "spine", "eyeL", "eyeR"])
        offsets[key].copyFrom(pose[key]);
      for (let j = 0; j < 2; j++) {
        const key = j ? "R" : "L",
          f = feet[j];
        const flat = solve(0.797 - f.lift, f.z),
          slope = solve(0.797 + pelvis - f.y - f.lift, f.z);
        const k = near && !p.air && p.immersion < 0.1 ? 1 : 0;
        const dh = (slope.hip - flat.hip) * k,
          dk = (slope.knee - flat.knee) * k;
        Quaternion.FromEulerAnglesToRef(dh, 0, 0, offsets["thigh" + key]);
        Quaternion.FromEulerAnglesToRef(dk, 0, 0, offsets["shin" + key]);
        Quaternion.FromEulerAnglesToRef(
          f.pitch - dh - dk,
          0,
          f.roll,
          offsets["foot" + key],
        );
      }
      external(pose, offsets, pelvis);
    } else for (const b of rig.bones) b.rotationQuaternion = pose[b.name];
    mat.diffuseColor.set(1 - 0.26 * p.wet, 1 - 0.26 * p.wet, 1 - 0.26 * p.wet);
    root.rotation.y = p.facing;
    stats.ms = performance.now() - start;
  }
  return { root, anim, stats, update };
}
