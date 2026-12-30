import { axes } from "../../sim/motion";
import { CameraRig } from "../player/CameraRig";
import "./touch.css";
export class Input {
  keys = new Set<string>();
  x = 0;
  z = 0;
  sprint = false;
  jump = false;
  read() {
    const [a, b] = axes(this.keys);
    const slow = this.keys.has("ControlLeft") ? 0.35 : 1;
    const jump = this.jump;
    this.jump = false;
    return {
      a: this.x || a * slow,
      b: this.z || b * slow,
      jump,
      sprint:
        this.sprint ||
        this.keys.has("ShiftLeft") ||
        this.keys.has("ShiftRight"),
    };
  }
  constructor(canvas: HTMLCanvasElement, rig: CameraRig, toggle: () => void) {
    const ui = document.createElement("section");
    ui.innerHTML = `<div id="pad"><span></span></div>
 <button id="jump" aria-label="Jump"><svg viewBox="0 0 32 32"><path d="M6 15L16 5L26 15M16 6V23M8 27H24"/></svg></button>
 <button id="sprint" aria-label="Sprint"><svg viewBox="0 0 32 32"><path d="M7 8L15 16L7 24M17 8L25 16L17 24"/></svg></button>`;
    document.body.append(ui);
    const pad = ui.querySelector("div")!,
      knob = ui.querySelector("span")!;
    ui.hidden = !matchMedia("(pointer:coarse)").matches;
    const pointers = new Map<
      number,
      { x: number; z: number; action: string }
    >();
    let lock: WakeLockSentinel | undefined;
    const wake = async () => {
      try {
        if (!lock || lock.released)
          lock = await navigator.wakeLock?.request("screen");
      } catch {}
    };
    window.addEventListener("keydown", (e) => {
      ui.hidden = true;
      if (e.code === "F1") {
        e.preventDefault();
        if (!e.repeat) toggle();
      }
      if (e.code === "Space" && !e.repeat) this.jump = true;
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("pointerdown", (e) => {
      const el = e.target as HTMLElement;
      if (el.closest("aside")) return;
      const touch = e.pointerType === "touch";
      ui.hidden = !touch;
      if (touch) void wake();
      const x = e.clientX,
        z = e.clientY;
      const action =
        el.closest("button")?.id ||
        (touch && x < innerWidth / 2 ? "move" : "look");
      pointers.set(e.pointerId, { x, z, action });
      if (
        pointers.size === 3 &&
        touch &&
        Array.from(pointers.values()).every((p) =>
          ["move", "look"].includes(p.action),
        )
      ) {
        toggle();
        reset();
        return;
      }
      el.setPointerCapture(e.pointerId);
      if (action === "jump") this.jump = true;
      if (action === "sprint") this.sprint = true;
      if (action === "move") {
        pad.style.left = x + "px";
        pad.style.top = z + "px";
      }
    });
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") ui.hidden = true;
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x,
        dy = e.clientY - p.z;
      if (p.action === "look") {
        rig.drag(dx, dy);
        p.x = e.clientX;
        p.z = e.clientY;
      }
      if (p.action === "move") {
        const l = Math.max(48, Math.hypot(dx, dy));
        this.x = dx / l;
        this.z = -dy / l;
        knob.style.translate = this.x * 40 + "px " + -this.z * 40 + "px";
      }
    });
    const center = () => {
      this.x = this.z = 0;
      pad.style.cssText = knob.style.cssText = "";
    };
    const up = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (p?.action === "move") center();
      if (p?.action === "sprint") this.sprint = false;
      pointers.delete(e.pointerId);
    };
    const reset = () => {
      pointers.clear();
      this.keys.clear();
      this.sprint = this.jump = false;
      center();
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", reset);
    window.addEventListener("orientationchange", reset);
    canvas.oncontextmenu = (e) => e.preventDefault();
  }
}
