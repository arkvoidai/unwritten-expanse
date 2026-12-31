import { device } from "./config/device";
import { lifecycle, record, restart, restore, session } from "./lifecycle";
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
import { CharacterController } from "../sim/motion";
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
  hero!: ReturnType<typeof character>;
  paused = document.hidden;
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
  async start(
    grid: Promise<
      Survey &
        Grove & { karst: Uint8Array; channel: Uint8Array; hydro: Uint8Array }
    >,
    progress: (n: number) => void,
  ) {
    let canvas = document.querySelector("canvas")!,
      engine: Engine | WebGPUEngine,
      reason = "";
    try {
      if (session("retry") === "1" || !(await WebGPUEngine.IsSupportedAsync))
        throw Error("adapter unavailable");
      const gpu = new WebGPUEngine(canvas, { antialias: false });
      await Promise.race([
        gpu.initAsync().then(() => gpu.prepareGlslangAndTintAsync()),
        new Promise((_, reject) =>
          setTimeout(() => reject(Error("initialization timeout")), 4500),
        ),
      ]);
      engine = gpu;
    } catch (err) {
      reason = "WebGPU: " + String(err).slice(0, 45);
      const fresh = canvas.cloneNode() as HTMLCanvasElement;
      canvas.replaceWith(fresh);
      canvas = fresh;
      engine = new Engine(canvas, !matchMedia("(pointer:coarse)").matches, {
        stencil: true,
      });
    }
    const quality = device(engine);
    engine.onContextLostObservable.add(() =>
      restart(this.player, "GPU context lost"),
    );
    const previous = session("error");
    if (previous) record(previous);
    window.addEventListener("resize", () => engine.resize());
    const scene = new Scene(engine);
    scene.metadata = { device: quality };
    const rig = (this.rig = new CameraRig(scene)),
      { sun, shadow } = (this.lighting = dawn(scene, this.atmosphere));
    if (navigator.webdriver) this.setTimeScale(0);
    const hero = (this.hero = character(scene, shadow));
    const survey = await grid;
    scene.metadata.times = Reflect.get(survey, "times");
    const h = (this.field = new Heightfield(survey.data, survey.maps));

    this.water = h.water = new Water(
      JSON.parse(new TextDecoder().decode(survey.channel)),
      (x, z) => h.at(x, z),
    );
    bake(scene, survey.hydro, this.lighting.phone);
    progress(51);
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
    progress(68);
    horizon(scene, h, this.atmosphere);
    const vegetation = (this.vegetation = await forest(
      scene,
      h,
      this.rocks.grove,
      shadow,
      this.atmosphere,
      this.lighting.phone,
    ));
    progress(82);
    this.waters = reach(
      scene,
      h,
      this.water,
      this.atmosphere,
      this.lighting.phone,
    );
    const shade = contact(scene, (x, z) => h.at(x, z));
    const p = (this.player = new CharacterController(
      (x, z) => h.at(x, z),
      vegetation.space,
      this.water,
    ));
    restore(p);
    rig.yaw = p.heading;
    updateGround(p.x, p.z);
    this.debug = overlay(scene, canvas, reason, this.atmosphere, shadow, p);
    const input = new Input(canvas, this.debug.toggle);
    let elapsed = 0,
      steer = 0,
      previousLook = 0,
      wasMoving = false;
    const last = new Vector3(p.x, p.y, p.z),
      next = last.clone();

    let resumed = true;
    lifecycle((hidden) => {
      this.paused = hidden;
      if (!hidden) {
        engine.resize();
        quality.adapt.reset();
        resumed = true;
      }
    });
    progress(90);
    // Start compiling before the first world draw. Do not wait on materials
    // which require a frame to initialize their render targets.
    scene.isReady();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    engine.runRenderLoop(() => {
      if (this.paused || document.hidden) return;
      const dt = resumed
        ? 1 / 60
        : Math.min(0.15, engine.getDeltaTime() / 1000);
      resumed = false;
      const flying = this.debug.flight.active;
      if (!flying) {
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
        const model = hero.root;
        Vector3.LerpToRef(last, next, elapsed * 60, model.position);
        model.position.y -= p.immersion;

        shade(model.position);
        hero.update(p, dt, rig.yaw, rig.pitch);
        rig.update(p, model.position, dt, input.intent.b > 0.55);
      } else this.debug.flight.step(rig.camera, h);
      const focus = flying ? rig.camera.position : hero.root.position;
      updateGround(focus.x, focus.z);
      vegetation.update(focus, dt);
      sun.position.copyFrom(focus).subtractInPlace(sun.direction.scale(200));
      if (this.ready && !document.hidden)
        this.atmosphere.advance(Math.min(1, engine.getDeltaTime() / 1000));
      this.waters.update(p, dt);
      scene.render();
      scene.metadata.first ??= performance.now();
      if (!this.ready) progress(96);
      if (!this.ready && scene.isReady()) {
        session("resume", "");
        session("error", "");
        setTimeout(() => session("retry", ""), 30000);
        this.loadMs = scene.metadata.ready = performance.now();
        this.ready = true;
        document.dispatchEvent(new Event("playable"));
        progress(100);
        const load = document.getElementById("load")!;
        load.style.opacity = "0";
        setTimeout(() => load.remove(), 500);
      }
      if (this.ready) {
        quality.step(
          engine.getDeltaTime(),
          performance.now() - rig.lastLook < 550 || flying,
        );
        if ("shadowMaxZ" in shadow) {
          const c = shadow as { shadowMaxZ: number };
          const target =
            quality.config.range * (quality.adapt.group >= 3 ? 0.72 : 1);
          if (Math.abs(c.shadowMaxZ - target) > 0.01)
            c.shadowMaxZ +=
              Math.sign(target - c.shadowMaxZ) *
              Math.min(1, Math.abs(target - c.shadowMaxZ));
        }
      }
    });
  }
}
