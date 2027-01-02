import {settlements} from "./ruins/Ruins"
import {particlesInAir} from "./atmosphere/mist/particles"
import {PostFXGraph,type Effects} from "./postfx/PostFX";
import { Lighting } from "./lighting/Lighting";
import { hall } from "./lighting/Hall";
import { landing } from "./lighting/LightManager";
import { initSurfaces } from "./materials/library";
import { atlas } from "./world/vegetation/Atlas";
import { StreamingManager } from "../sim/stream";
import { Lands } from "./stream/Lands";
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
import { Engine, WebGPUEngine, Scene, Vector3 } from "./engine";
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
import {Weather} from "./weather/Weather"
export class Game {
  weather!:Weather;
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
  post!:Effects;
  ready = false;
  stream!: StreamingManager;
  fast = false;
  teleport: (x: number, z: number) => void = () => {};
  streamAt!: (
    x: number,
    z: number,
    vx: number,
    vz: number,
    yaw: number,
  ) => void;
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
    fallback: (reason: unknown) => void,
    cancelled = () => false,
  ) {
    let canvas = document.querySelector("canvas")!,
      engine: Engine | WebGPUEngine,
      reason = "";
    try {
      if (
        session("retry") === "1" ||
        new URLSearchParams(location.search).has("retry") ||
        !(await Promise.race([
          WebGPUEngine.IsSupportedAsync,
          new Promise<boolean>((r) => setTimeout(() => r(false), 900)),
        ]))
      )
        throw Error("adapter unavailable");
      const gpu = new WebGPUEngine(canvas, {
        useLargeWorldRendering: true,
        antialias: false,
      });
      await Promise.race([
        gpu.initAsync().then(() => gpu.prepareGlslangAndTintAsync()),
        new Promise((_, reject) =>
          setTimeout(() => reject(Error("initialization timeout")), 1800),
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
        useLargeWorldRendering: true,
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
    scene.imageProcessingConfiguration.applyByPostProcess=true;
    scene.imageProcessingConfiguration.skipFinalColorClamp=true;
    const rig = (this.rig = new CameraRig(scene)),
      { sun, shadow } = (this.lighting = dawn(scene, this.atmosphere));
    if (navigator.webdriver) this.setTimeScale(0);
    scene.metadata.local = new Lighting(scene, this.atmosphere);
    this.post=scene.metadata.post=new PostFXGraph(scene).apply(quality.tier,this.atmosphere,{mode:"play",focus:3,forest:0});
    const hero = (this.hero = character(scene, shadow));
    // Begin sky, hero and shadow compilation while the survey is in flight.
    scene.isReady(false);
    const [survey, canopy] = await Promise.all([
      grid,
      atlas(scene),
      initSurfaces(scene, this.atmosphere),
    ]);
    if (cancelled()) return;
    scene.metadata.times = Reflect.get(survey, "times");
    const h = (this.field = new Heightfield(survey.data, survey.maps));

    h.cells = Reflect.get(survey, "cells");
    h.outer = Reflect.get(survey, "outer");
    this.water = h.water = new Water(
      JSON.parse(new TextDecoder().decode(survey.channel)),
      (x, z) => h.at(x, z),
    );
    bake(scene, survey.hydro, this.lighting.phone);
    progress(51);
    const rocks = karst(
      scene,
      h,
      survey.karst,
      survey,
      shadow,
      this.lighting.phone,
    );
    // The contact mask is finalized by karst. Build independent scenery now.
    horizon(scene, h, this.atmosphere);
    this.rocks = await rocks;
    const updateGround = (this.updateTerrain = await terrain(
      scene,
      h,
      survey,
      progress,
    ));
    progress(68);
    scene.getMeshByName("Reach")?.isReady(true);
    const vegetation = (this.vegetation = await forest(
      scene,
      h,
      this.rocks.grove,
      shadow,
      this.atmosphere,
      this.lighting.phone,
      canopy,
    ));
    progress(82);
    this.waters = reach(
      scene,
      h,
      this.water,
      this.atmosphere,
      this.lighting.phone,
    );
    particlesInAir(scene,h,this.water,this.waters.audio.waterfall)
    const carry = hall(
      scene,
      shadow,
      this.rocks.proxies,
      hero.root,
      this.water,
    );
    const floor = (x: number, z: number) => Math.max(h.at(x, z), landing(x, z));
    const shade = contact(scene, floor);
    const p = (this.player = new CharacterController(
      floor,
      vegetation.space,
      this.water,
    ));
    restore(p);
    rig.yaw = p.heading;
    updateGround(p.x, p.z);
    const lands = new Lands(
      scene,
      h.outer!,
      vegetation.space,
      vegetation.foliage.m,
      this.rocks.proxies,
    );
    await lands.far();
    const manager =
      (this.stream =
      scene.metadata.stream =
        new StreamingManager(h.cells!, lands, this.lighting.phone ? 2 : 4));
    scene.metadata.ruins=await settlements(scene,manager,vegetation.space,shadow);
    const q = manager.queue;
    const waterNodes = this.waters.meshes.map((mesh) => ({
      mesh,
      centre: mesh.getBoundingInfo().boundingBox.centerWorld.clone(),
    }));
    let riverX = Infinity,
      riverZ = Infinity;
    const origin = manager.origin;
    origin.subscribe((x, z) => {
      scene.metadata.gridOrigin = [x, z];
    });
    this.streamAt = (x, z, vx, vz, yaw) => {
      manager.frame(x, z, vx, vz, yaw, () => {
        lands.setIndoor(manager.indoor);
        q.add("terrain", "terrain", x, z, () => {
          const end = performance.now() + 0.3;
          do {
            const bytes = updateGround.advance(x, z);
            manager.terrainBusy = bytes >= 0;
            if (bytes < 0) break;
            manager.uploaded += bytes;
          } while (performance.now() < end);
        });
        q.add("worker", "load", x, z, () => lands.workers.step());
        q.add("canopy", "trees", x, z, () => vegetation.tick(x, z));
        q.add("karst", "rocks", x, z, () => this.rocks.refresh());
        q.add("river", "water", x, z, () => {
          if (Math.hypot(riverX - x, riverZ - z) < 64) return;
          riverX = x;
          riverZ = z;
          for (const { mesh, centre } of waterNodes) {
            const d = Math.hypot(centre.x - x, centre.z - z);
            if (d < 1500) mesh.setEnabled(true);
            else if (d > 1760) mesh.setEnabled(false);
          }
        });
      });
    };
    // Warm the spawn collision ring before accepting movement.
    do {
      if (cancelled()) return;
      this.streamAt(p.x, p.z, 0, 0, rig.yaw);
      if ([...manager.live].every((t) => t.stage === "active")) break;
      await new Promise<void>((r) => setTimeout(r, 1));
    } while (true);
    this.weather=scene.metadata.weather=new Weather(scene,this.atmosphere,shadow,h,this.water,vegetation.data);
    this.debug = overlay(scene, canvas, reason, this.atmosphere, shadow, p);
    // No movement, stale gestures or touch controls behind the first frame.
    let input: Input | undefined;
    let elapsed = 0,
      steer = 0,
      previousLook = 0,
      wasMoving = false;
    const last = new Vector3(p.x, p.y, p.z),
      next = last.clone();

    const safe = last.clone();
    this.teleport = (x, z) => {
      if (!Number.isFinite(x + z) || Math.max(Math.abs(x), Math.abs(z)) > 4039)
        return;
      p.x = x;
      p.z = z;
      p.y = floor(x, z);
      p.peak = p.y;
      p.immersion = p.dive = p.speed = p.vx = p.vy = p.vz = 0;
      p.state = "grounded";
      rig.eye = NaN;
      last.set(x, p.y, z);
      next.copyFrom(last);
      safe.copyFrom(last);
    };
    scene.metadata.travel = {
      jump: this.teleport,
      toggle: () => (this.fast = !this.fast),
    };
    window.addEventListener("keydown", (e) => {
      if (e.code === "F8" && !e.repeat) this.fast = !this.fast;
    });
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
    // Hidden LODs and distant scenery compile when first selected by
    // the camera. Only visible meshes should gate the opening frame.
    for (const mesh of scene.meshes)
      if (mesh.isEnabled() && mesh.isVisible) mesh.isReady(true);
    const frame = () => {
      if (cancelled()) return engine.stopRenderLoop(frame);
      if (this.paused || document.hidden) return;
      const dt = resumed
        ? 1 / 60
        : Math.min(0.15, engine.getDeltaTime() / 1000);
      resumed = false;
      const flying = this.debug.flight.active;
      if (!flying && input) {
        elapsed += dt;
        while (elapsed >= 1 / 60) {
          last.copyFrom(next);
          const intent = input.read();
          rig.look(intent);
          if (!wasMoving || previousLook !== rig.lastLook) steer = rig.yaw;
          previousLook = rig.lastLook;
          if (this.fast) {
            const dx =
                intent.a * Math.cos(rig.yaw) + intent.b * Math.sin(rig.yaw),
              dz = intent.b * Math.cos(rig.yaw) - intent.a * Math.sin(rig.yaw);
            const scale = 60 / Math.max(1, Math.hypot(dx, dz));
            p.vx = scale * dx;
            p.vz = scale * dz;
            p.x = Math.max(-4039, Math.min(4039, p.x + p.vx / 60));
            p.z = Math.max(-4039, Math.min(4039, p.z + p.vz / 60));
            p.y = h.at(p.x, p.z) + 10;
            p.vy = 0;
            p.state = "airborne";
            p.peak = p.y;
          } else p.step(intent, steer);
          if (
            !Number.isFinite(p.x + p.y + p.z) ||
            p.y < h.at(p.x, p.z) - 2 ||
            Math.max(Math.abs(p.x), Math.abs(p.z)) > 4050
          )
            this.teleport(safe.x, safe.z);
          else if (p.state === "grounded") safe.set(p.x, p.y, p.z);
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
      } else if (flying) this.debug.flight.step(rig.camera, h);
      else {
        hero.root.position.copyFrom(next);
        shade(next);
        hero.update(p, dt, rig.yaw, rig.pitch);
        rig.update(p, next, dt, false);
      }
      const focus = flying ? rig.camera.position : hero.root.position;
      this.post.gameplay.forest=h.forest(focus.x,focus.z);
      vegetation.update(focus, dt, false);
      this.streamAt(focus.x, focus.z, p.vx, p.vz, rig.yaw);
      sun.position.copyFrom(focus).subtractInPlace(sun.direction.scale(200));
      if (this.ready && !document.hidden)
        this.atmosphere.advance(Math.min(1, engine.getDeltaTime() / 1000));
      this.weather.update(dt,focus);
      carry(input?.lantern ?? false);
      this.waters.update(p, dt);
      scene.metadata.scheduled = true;
      scene.render();
      scene.metadata.scheduled = false;
      scene.metadata.first ??= performance.now();
      if (!this.ready) {
        progress(96);
        const age = performance.now() - scene.metadata.first;
        // Some optional effects can compile late. Never expose an empty or
        // terrain-only frame while the character shaders are still pending.
        const active = scene.getActiveMeshes();
        let visibleReady = scene.getActiveIndices() > 5000,
          groundReady = false;
        for (let i = 0; i < active.length; i++) {
          const mesh = active.data[i];
          const ready = mesh.isReady(true);
          if (
            ready &&
            (mesh.name === "Reach" ||
              mesh.name === "Upland" ||
              mesh.name === "Outer survey")
          )
            groundReady = true;
          if (!ready) visibleReady = false;
        }
        const playable =
          this.post.ready() && groundReady &&
          scene.getActiveIndices() > 5000 &&
          (visibleReady || age > 2800) &&
          hero.root
            .getChildMeshes()
            .some((mesh) => mesh.isEnabled() && mesh.isReady(true));
        if (!playable) {
          if (age > 12000) {
            engine.stopRenderLoop(frame);
            if (!session("retry") && !location.search.includes("retry="))
              restart(p, "Renderer startup timed out");
            else fallback("Renderer startup timed out");
          }
          return;
        }
        input = new Input(canvas, this.debug.toggle);
        elapsed = 0;
        performance.mark("world-playable");
        session("resume", "");
        session("error", "");
        setTimeout(() => session("retry", ""), 30000);
        this.loadMs = scene.metadata.ready = performance.now();
        this.ready = true;
        document.dispatchEvent(new Event("playable"));
        progress(100);
        const load = document.getElementById("load");
        if (load) {
          load.style.pointerEvents = "none";
          load.style.opacity = "0";
          setTimeout(() => load.remove(), 460);
        }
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
    };
    engine.runRenderLoop(frame);
  }
}
