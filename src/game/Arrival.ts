import { CharacterController } from "../sim/motion";
import { Heightfield, clamp, spawn } from "../sim/height";
import { Space } from "../sim/space";
import { Input } from "./input/Input";
import { restore, restart } from "./lifecycle";
import { landscape } from "./Ridge";

function terrain() {
  const bytes = Uint8Array.from(atob(__ARRIVAL__), (v) => v.charCodeAt(0));
  let cursor = 0;
  const grids = [48, 56, 32].map((r, i) => {
    const values = new Float32Array((2 * r + 1) ** 2);
    for (let j = 0; j < values.length; j++)
      values[j] = i
        ? bytes[cursor++] * 4
        : (bytes[cursor++] + 256 * bytes[cursor++]) / 64;
    return new Heightfield(values);
  });
  return (x: number, z: number) => {
    z -= spawn;
    const d = Math.max(Math.abs(x), Math.abs(z));
    if (d <= 92) return grids[0].at(x, z);
    const far = grids[2].at(x / 30, z / 30);
    if (d >= 448) return far;
    const mid = grids[1].at(x / 4, z / 4);
    if (d < 96) return mid + ((grids[0].at(x, z) - mid) * (96 - d)) / 4;
    return mid + (far - mid) * clamp((d - 376) / 72);
  };
}

// The renderer changes once, but touch capture and the simulated player persist.
export class Arrival {
  player = new CharacterController(terrain(), new Space());
  input: Input;
  yaw = 0;
  pitch = 0.089;
  active = true;
  failed = false;
  toggle?: () => void;
  paint: ReturnType<typeof landscape>;
  private id = 0;
  private canvas = document.createElement("canvas");
  constructor() {
    const p = this.player;
    restore(p);
    this.yaw = p.heading;
    this.canvas.id = "ridge";
    const load = document.getElementById("load")!;
    load.before(this.canvas);
    this.paint = landscape(this.canvas, p);
    this.input = new Input(this.canvas, () => {
      if (this.failed) restart(p);
      else this.toggle?.();
    });
    let previous = performance.now(),
      elapsed = 0,
      painted = 0;
    const frame = (now: number) => {
      if (!this.active) return;
      this.id = requestAnimationFrame(frame);
      if (document.hidden) {
        previous = now;
        return;
      }
      elapsed += Math.min(0.12, (now - previous) / 1000);
      previous = now;
      while (elapsed >= 1 / 60) {
        const i = this.input.read();
        this.yaw += i.lookX;
        this.pitch = clamp(this.pitch + i.lookY, -0.35, 1.17);
        p.step(i, this.yaw);
        elapsed -= 1 / 60;
      }
      if (now - painted >= (p.speed > 0 ? 32 : 65)) {
        this.paint(this.yaw, this.pitch, now);
        painted = now;
      }
    };
    this.paint(this.yaw, this.pitch, previous);
    load.classList.add("streaming");
    performance.mark("ridge-playable");
    this.id = requestAnimationFrame(frame);
  }
  stop() {
    this.active = false;
    cancelAnimationFrame(this.id);
  }
  reveal() {
    this.stop();
    this.canvas.style.opacity = "0";
    this.paint = () => {};
    setTimeout(() => {
      this.canvas.remove();
      this.canvas.width = this.canvas.height = 0;
    }, 360);
  }
}
