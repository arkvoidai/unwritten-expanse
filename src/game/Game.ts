import { horizon } from "./world/Horizon";
import { karst } from "./world/Karst";
import { Water } from "../sim/water";
import { bake } from "./world/water/Surface";
import { reach } from "./world/water/Reach";
import { Grove } from "../sim/ecology";
import { AtmosphereState } from "./world/atmosphere/AtmosphereState";
import { M } from "./config/movement";
import { contact } from "./player/Contact";
import { Engine, WebGPUEngine, Scene, Vector3 } from "@babylonjs/core";
import { Heightfield, Survey } from "../sim/height";
import { angle, CharacterController } from "../sim/motion";
import { CameraRig } from "./player/CameraRig";
import { character } from "./player/CharacterModel";
import { terrain } from "./world/TerrainMesh";
import { dawn } from "./world/Sky";
import { forest } from "./world/Forest";
import { overlay } from "./debug/Overlay";
import { Input } from "./input/Input";
export interface PoseOffsets {
  look: number;
  lean: number;
  squash: number;
}
export class Game {
  readonly atmosphere = new AtmosphereState();
  lighting!: ReturnType<typeof dawn>;
  setTimeOfDay(hours: number) {
    this.atmosphere.setTimeOfDay(hours);
  }
  setTimeScale(scale: number) {
    this.atmosphere.setTimeScale(scale);
  }
  ready = false;
  loadMs = 0;
  rig!: CameraRig;
  player!: CharacterController;
  field!: Heightfield;
  water!: Water;
  waters!: ReturnType<typeof reach>;
  rocks!: Awaited<ReturnType<typeof karst>>;
  vegetation!: Awaited<ReturnType<typeof forest>>;
  updateTerrain!: (x: number, z: number) => void;
  debug!: ReturnType<typeof overlay>;
  async start() {
    const progress = (n: number) =>
      (document.querySelector("b")!.style.width = n + "%");
    const worker = new Worker(
      new URL("./world/grid.worker.ts", import.meta.url),
      { type: "module" },
    );
    const grid = new Promise<
      Survey &
        Grove & { karst: Uint8Array; channel: Uint8Array; hydro: Uint8Array }
    >((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data);
      worker.onerror = reject;
    });
    worker.postMessage(new URL("./world/", document.baseURI).href);
    progress(16);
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
    const rig = (this.rig = new CameraRig(scene)),
      { sun, shadow } = (this.lighting = dawn(scene, this.atmosphere));
    if (navigator.webdriver) this.setTimeScale(0);
    const survey = await grid;
    const h = (this.field = new Heightfield(survey.data, survey.maps));
    worker.terminate();
    this.water = h.water = new Water(
      JSON.parse(new TextDecoder().decode(survey.channel)),
      (x, z) => h.at(x, z),
    );
    bake(scene, survey.hydro, this.lighting.phone);
    horizon(scene, h, this.atmosphere);
    this.rocks = await karst(
      scene,
      h,
      survey.karst,
      survey,
      shadow,
      this.lighting.phone,
    );
    const updateGround = (this.updateTerrain = await terrain(
      scene,
      h,
      survey,
      progress,
    ));
    progress(73);
    const vegetation = (this.vegetation = await forest(
      scene,
      h,
      this.rocks.grove,
      shadow,
      this.atmosphere,
      this.lighting.phone,
    ));
    this.waters = reach(
      scene,
      h,
      this.water,
      this.atmosphere,
      this.lighting.phone,
    );
    const shade = contact(scene, (x, z) => h.at(x, z));
    const animate = await character(scene, shadow);
    const p = (this.player = new CharacterController(
      (x, z) => h.at(x, z),
      vegetation.space,
      this.water,
    ));
    this.debug = overlay(scene, canvas, reason, this.atmosphere, shadow);
    const input = new Input(canvas, this.debug.toggle);
    let elapsed = 0,
      frames = 0,
      total = 0,
      steer = 0,
      previousLook = 0,
      wasMoving = false;
    const last = new Vector3(p.x, p.y, p.z),
      next = last.clone();
    const pose: PoseOffsets = { look: 0, lean: 0, squash: 0 };
    progress(88);
    engine.runRenderLoop(() => {
      const dt = Math.min(0.15, engine.getDeltaTime() / 1000);
      elapsed += dt;
      while (elapsed >= 1 / 60) {
        last.copyFrom(next);
        const intent = input.read();
        rig.look(intent);
        if (!wasMoving || previousLook !== rig.lastLook) steer = rig.yaw;
        previousLook = rig.lastLook;
        p.step(intent, steer);
        if (p.jumped || p.landed)
          navigator.vibrate?.(p.jumped ? 12 : Math.min(42, 9 + p.landed * 8));
        if (p.landed > M.hardFall) rig.impact = M.shake;
        wasMoving = p.speed > 0;
        next.set(p.x, p.y, p.z);
        elapsed -= 1 / 60;
      }
      const model = animate(p.speed, p.air, dt, p.immersion, p.wet);
      Vector3.LerpToRef(last, next, elapsed * 60, model.position);
      model.position.y -= p.immersion;
      updateGround(model.position.x, model.position.z);
      vegetation.update(model.position, dt);
      shade(model.position);
      pose.look = angle(p.facing, p.heading) * 0.32;
      pose.lean = (M.lean * p.speed) / M.sprint;
      pose.squash = M.squash * Math.min(1, p.recovery / 0.13);
      model.rotation.y = p.facing;
      if (model.metadata?.head) model.metadata.head.rotation.y = pose.look;
      model.rotation.x = pose.lean;
      model.scaling.y = 1 - pose.squash;
      rig.update(p, model.position, dt, input.intent.b > 0.55);
      sun.position
        .copyFrom(model.position)
        .subtractInPlace(sun.direction.scale(200));
      if (this.ready && !document.hidden)
        this.atmosphere.advance(Math.min(1, engine.getDeltaTime() / 1000));
      this.waters.update(p, dt);
      scene.render();
      if (!this.ready && scene.isReady()) {
        this.loadMs = performance.now();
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
