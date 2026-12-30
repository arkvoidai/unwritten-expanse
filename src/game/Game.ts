import { contact } from "./player/Contact";
import { grass } from "./world/Grass";
import { Engine, WebGPUEngine, Scene, Vector3 } from "@babylonjs/core";
import { Heightfield } from "../sim/height";
import { CharacterController } from "../sim/motion";
import { CameraRig, angle } from "./player/CameraRig";
import { character } from "./player/CharacterModel";
import { terrain } from "./world/TerrainMesh";
import { dawn } from "./world/Sky";
import { forest } from "./world/Forest";
import { overlay } from "./debug/Overlay";
import { Input } from "./input/Input";
export class Game {
  ready = false;
  player!: CharacterController;
  field!: Heightfield;
  debug!: ReturnType<typeof overlay>;
  async start() {
    const progress = (n: number) =>
      (document.querySelector("b")!.style.width = n + "%");
    const worker = new Worker(
      new URL("./world/grid.worker.ts", import.meta.url),
      { type: "module" },
    );
    const grid = new Promise<Heightfield>(
      (resolve) => (worker.onmessage = (e) => resolve(new Heightfield(e.data))),
    );
    let canvas = document.querySelector("canvas")!,
      engine: Engine | WebGPUEngine,
      reason = "";
    try {
      if (!(await WebGPUEngine.IsSupportedAsync))
        throw Error("adapter unavailable");
      const gpu = new WebGPUEngine(canvas, { antialias: false });
      await Promise.race([
        gpu.initAsync().then(() => gpu.prepareGlslangAndTintAsync()),
        new Promise((_, reject) =>
          setTimeout(() => reject(Error("initialization timeout")), 8000),
        ),
      ]);
      engine = gpu;
    } catch (err) {
      reason = "WebGPU: " + String(err).slice(0, 45);
      const fresh = canvas.cloneNode() as HTMLCanvasElement;
      canvas.replaceWith(fresh);
      canvas = fresh;
      engine = new Engine(canvas, true, { stencil: true });
    }
    const max = Math.min(
      devicePixelRatio,
      Number(localStorage.getItem("maxDPR")) || 1.5,
    );
    let scale = max;
    engine.setHardwareScalingLevel(1 / scale);
    window.addEventListener("resize", () => engine.resize());
    const scene = new Scene(engine);
    scene.metadata = {};
    const rig = new CameraRig(scene),
      { sun, shadow } = dawn(scene);
    const h = (this.field = await grid);
    worker.terminate();
    await terrain(scene, h, progress);
    progress(73);
    const trunks = forest(scene, h, shadow);
    grass(scene, h);
    const shade = contact(scene, (x, z) => h.at(x, z));
    const animate = await character(scene, shadow);
    const p = (this.player = new CharacterController(
      (x, z) => h.at(x, z),
      trunks,
    ));
    this.debug = overlay(scene, canvas, reason);
    const input = new Input(canvas, rig, this.debug.toggle);
    let elapsed = 0,
      frames = 0,
      total = 0,
      steer = 0,
      previousLook = 0,
      wasMoving = false;
    const last = new Vector3(p.x, p.y, p.z),
      next = last.clone();
    progress(88);
    engine.runRenderLoop(() => {
      const dt = Math.min(0.15, engine.getDeltaTime() / 1000);
      elapsed += dt;
      while (elapsed >= 1 / 60) {
        last.copyFrom(next);
        const { a, b, jump, sprint } = input.read();
        if (!wasMoving || previousLook !== rig.lastLook) steer = rig.yaw;
        previousLook = rig.lastLook;
        p.step(a, b, steer, sprint, jump);
        wasMoving = p.speed > 0;
        next.set(p.x, p.y, p.z);
        elapsed -= 1 / 60;
      }
      const model = animate(p.speed, p.air, dt);
      Vector3.LerpToRef(last, next, elapsed * 60, model.position);
      shade(model.position);
      model.rotation.y +=
        angle(model.rotation.y, p.heading) * (1 - Math.exp(-dt * 15));
      rig.update(p.ground, model.position, dt, p.heading, p.speed > 3);
      sun.position
        .copyFrom(model.position)
        .subtractInPlace(sun.direction.scale(200));
      scene.render();
      if (!this.ready && scene.isReady()) {
        this.ready = true;
        progress(100);
        const load = document.getElementById("load")!;
        load.style.opacity = "0";
        setTimeout(() => load.remove(), 500);
      }
      if (this.ready) {
        total += engine.getDeltaTime();
        if (++frames === 45) {
          const adjusted = Math.min(
            max,
            Math.max(
              0.65,
              scale + (total > 1500 ? -0.12 : total < 1050 ? 0.06 : 0),
            ),
          );
          if (adjusted !== scale)
            engine.setHardwareScalingLevel(1 / (scale = adjusted));
          frames = total = 0;
        }
      }
    });
  }
}
