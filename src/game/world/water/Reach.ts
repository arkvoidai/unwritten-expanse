import {
  Color3,
  Color4,
  DynamicTexture,
  Matrix,
  MeshBuilder,
  ParticleSystem,
  Quaternion,
  RawTexture,
  Scene,
  StandardMaterial,
  Texture,
  Vector2,
  Vector3,
} from "../../engine";
import { Heightfield, random } from "../../../sim/height";
import { dry, Water } from "../../../sim/water";
import { CharacterController } from "../../../sim/motion";
import { AtmosphereState } from "../atmosphere/AtmosphereState";
import { surface } from "./Surface";

function banks(scene: Scene, h: Heightfield, water: Water) {
  const r = random(66);
  const stone = MeshBuilder.CreateIcoSphere(
    "wet shale",
    { subdivisions: 1 },
    scene,
  );
  const reed = MeshBuilder.CreateCylinder(
    "sedge",
    { diameterBottom: 0.052, diameterTop: 0.005, height: 1, tessellation: 3 },
    scene,
  );
  const entries: number[] = [];
  for (const mesh of [stone, reed]) {
    const stones = mesh === stone,
      transforms: number[] = [];
    const mat = new StandardMaterial(mesh.name, scene);
    mat.diffuseColor = Color3.FromHexString(stones ? "#665e52" : "#87924e");
    mat.specularColor.set(0.055, 0.054, 0.052);
    mesh.receiveShadows = true;
    mesh.material = mat;
    for (const p of water.path) {
      if (p.type === "fall" || p.depth < 0.2) continue;
      for (let j = 0; j < 6; j++) {
        if (!stones && (p.speed > 1.6 || r() > 0.26)) continue;
        const x =
            p.x +
            (p.r + (r() - 0.61) * (stones ? 9 : 2)) * (r() < 0.5 ? 1 : -1),
          z = p.z + r() * 2,
          y = h.at(x, z);
        if (h.slope(x, z) > 0.7) continue;
        const s = stones ? 0.07 + 0.57 * r() ** 5 : 0.51 + 0.76 * r();
        if (!stones) entries.push(x, y, z, s);
        for (let i = 0; i < (stones ? 1 : 9); i++) {
          const scale = stones
            ? new Vector3(s, s * 0.72, s * 1.24)
            : new Vector3(1, s, 1);
          const pos = stones
            ? new Vector3(x, y, z)
            : new Vector3(x + r() * 0.32, y + s * 0.41, z + r() * 0.32);
          transforms.push(
            ...Matrix.Compose(
              scale,
              Quaternion.RotationYawPitchRoll(r() * 6, r() * 0.54, r() * 0.35),
              pos,
            ).asArray(),
          );
        }
      }
    }
    if (stones) {
      // Fractured limestone ribs break up the lip on both sides of the chute.
      const lip = water.path.find((p) => p.z === 154)!;
      for (const side of [-1, 1])
        for (let j = 0; j < 38; j++) {
          const u = r(),
            size = 2 + 4 * r();
          const x = lip.x + side * (8 + 16 * r()),
            z = 144 + u * 10;
          const y = h.at(x, z);
          transforms.push(
            ...Matrix.Compose(
              new Vector3(size, size * (1.4 + r()), size * 0.79),
              Quaternion.RotationYawPitchRoll(r(), 0.16 * r(), 0.31 * r()),
              new Vector3(x, y, z),
            ).asArray(),
          );
        }
    }
    mesh.thinInstanceSetBuffer(
      "matrix",
      new Float32Array(transforms),
      16,
      true,
    );
  }
  return new Float32Array(entries);
}

function particles(
  scene: Scene,
  name: string,
  capacity: number,
  size: number,
  life: number,
) {
  const tex = new DynamicTexture(name, 64, scene, false);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, name === "bubbles" ? "#ffffff08" : "#ffffffed");
  g.addColorStop(0.7, name === "bubbles" ? "#fafaff95" : "#ffffff44");
  g.addColorStop(1, "#ffffff00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  tex.update();
  const p = new ParticleSystem(name, capacity, scene);
  p.particleTexture = tex;
  p.emitter = Vector3.Zero();
  p.minSize = size * 0.38;
  p.maxSize = size;
  p.minLifeTime = life * 0.54;
  p.maxLifeTime = life;
  p.colorDead = new Color4(0.75, 0.84, 0.88, 0);
  p.blendMode = ParticleSystem.BLENDMODE_STANDARD;
  p.emitRate = 0;
  p.start();
  return p;
}

export function reach(
  scene: Scene,
  h: Heightfield,
  water: Water,
  state: AtmosphereState,
  phone: boolean,
) {
  const { mat, meshes, impact } = surface(scene, water, h, state, phone);
  const reeds = banks(scene, h, water);
  const spray = particles(
    scene,
    "spray",
    scene.metadata.device.config.particles,
    5.2,
    1.75,
  );
  spray.emitter = impact;
  spray.minEmitBox.set(-6, 0, -2);
  spray.maxEmitBox.set(6, 1, 1);
  spray.direction1.set(-3, 1, -4);
  spray.direction2.set(3, 6, 0);
  const splash = particles(scene, "splash", 72, 0.12, 0.5);
  splash.minEmitBox.set(-0.2, 0, -0.2);
  splash.maxEmitBox.set(0.2, 0.05, 0.2);
  splash.gravity.y = -10;
  splash.direction1.set(-1.3, 1.2, -1.3);
  splash.direction2.set(1.3, 3, 1.3);
  const bubbles = particles(scene, "bubbles", 70, 0.078, 2);
  bubbles.direction1.set(-0.09, 0.4, -0.09);
  bubbles.direction2.set(0.12, 1.3, 0.1);
  bubbles.minEmitBox.set(-2, -1, -2);
  bubbles.maxEmitBox.set(2, 0, 2);
  const n = phone ? 48 : 96,
    bytes = new Uint8Array(n * n * 4).fill(128);
  const wake = RawTexture.CreateRGBATexture(
    bytes,
    n,
    n,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  const origin = new Vector2(),
    flood = new Vector2(),
    sample = dry(),
    cam = dry(),
    rings = new Float32Array(36).fill(-100);
  mat.setTexture("wake", wake).setVector2("wakeOrigin", origin);
  const sky = scene.getMeshByName("sky")!,
    clear = scene.clearColor.clone();
  const audio = { waterfall: impact, roar: 0, splashes: 0 };
  let start = 0,
    time = 0,
    last = -1,
    stamp = 0,
    wet = false,
    under = false;
  function update(p: CharacterController, dt: number) {
    const c = scene.activeCamera!.position;
    time += dt;
    scene.metadata.waterClock.x = time;
    mat.setFloat("seconds", time).setVector2("flood",flood.set(water.rise,water.runoff));
    const rainfall=state.weather.rain
    if(rainfall>.03&&time-rings[(start+rings.length-1)%rings.length]>.12/rainfall){
      const x=p.x+5*Math.sin(time*71.7),z=p.z+5*Math.sin(time*83.2)
      if(water.isWater(x,z)){
        rings[start]=x;rings[start+1]=z;rings[start+2]=time
        start=(start+3)%rings.length
      }
    }
    const cell = water.sample(p.x, p.z, sample),
      touch = cell.isWater && p.y <= cell.surfaceY + 0.07;
    if (touch && (!wet || (time - last > 0.27 && p.speed > 0.23))) {
      rings[start] = p.x;
      rings[start + 1] = p.z;
      rings[start + 2] = last = time;
      start = (start + 3) % rings.length;
      splash.manualEmitCount = wet ? 6 : 24;
      (splash.emitter as Vector3).set(p.x, cell.surfaceY + 0.05, p.z);
      audio.splashes++;
    }
    wet = touch;
    if (time - stamp > 0.045 && (time-last<2.6||time-rings[(start+rings.length-1)%rings.length]<2.6)) {
      stamp = time;
      origin.set(p.x, p.z);
      for (let i = 0; i < n * n; i++) {
        let dx = 0,
          dz = 0;
        for (let k = 0; k < rings.length; k += 3) {
          const age = time - rings[k + 2];
          if (age > 2.5) continue;
          const x = p.x + (((i % n) + 0.5) / n - 0.5) * 12 - rings[k],
            z = p.z + ((Math.floor(i / n) + 0.5) / n - 0.5) * 12 - rings[k + 1];
          const d = Math.sqrt(x * x + z * z) + 0.001,
            e = d - 1.48 * age;
          if (Math.abs(e) > 0.64) continue;
          const f =
            (Math.sin(14 * e) * Math.exp(-e * e * 7) * (1 - age * 0.4) * 95) /
            d;
          dx += x * f;
          dz += z * f;
        }
        bytes[i * 4] = Math.min(255, Math.max(0, 128 + dx));
        bytes[i * 4 + 1] = Math.min(255, Math.max(0, 128 + dz));
      }
      wake.update(bytes);
    }
    const distance = Vector3.Distance(c, impact);
    audio.roar = Math.min(1,(1+.35*water.runoff)*Math.max(0, 1 - distance / 140));
    spray.emitRate =
      distance < 480 && scene.metadata.mist.enabled && !under
        ? scene.metadata.device.config.particles *
          0.44 *
          (scene.metadata.mist.loss >= 2 ? 0.5 : 1)
        : 0;
    const s = state.current;
    for (const system of [spray, splash, bubbles]) {
      const a = system === spray ? 0.36 : 0.73;
      system.color1.set(s.fr, s.fg, s.fb, a);
      system.color2.set(s.fr * 0.82, s.fg * 0.94, s.fb, a);
    }
    water.sample(c.x, c.z, cam);
    const submerged =
      cam.isWater && c.y < cam.surfaceY + (under ? 0.085 : -0.085);
    if (submerged !== under) {
      under = submerged;
      sky.setEnabled(!under);
      if (!under) {
        scene.clearColor.copyFrom(clear);
        scene.fogStart = s.sx * s.light;
        scene.fogEnd = s.sz * s.light;
        scene.fogDensity = s.fog;
        scene.fogColor.set(s.fr, s.fg, s.fb);
      }
    }
    if (under) {
      const brightness = 0.18 + 0.82 * s.light;
      scene.fogDensity = 0.078;
      scene.fogStart = scene.fogEnd = 0;
      scene.fogColor.set(
        0.038 * brightness,
        0.195 * brightness,
        0.219 * brightness,
      );
      scene.clearColor.set(
        scene.fogColor.r,
        scene.fogColor.g,
        scene.fogColor.b,
        1,
      );
      (bubbles.emitter as Vector3).copyFrom(c);
    }
    bubbles.emitRate = under ? 27 : 0;
  }
  return {
    update,
    meshes,
    audio,
    reeds,
    get underwater() {
      return under;
    },
  };
}
