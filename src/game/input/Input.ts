import { axes, Intent } from "../../sim/motion";
import { M } from "../config/movement";

export class Input {
  keys = new Set<string>();
  x = 0;
  z = 0;
  lantern = false;
  sprint = false;
  jump = false;
  intent = new Intent();
  held = false;
  latched = false;
  padDown = false;
  lx = 0;
  ly = 0;
  holdUntil = 0;
  read() {
    const i = this.intent;
    axes(this.keys, i);
    if (this.keys.has("ControlLeft")) {
      i.a /= 3;
      i.b /= 3;
    }
    if (this.x || this.z) {
      i.a = this.x;
      i.b = this.z;
    }
    if (this.holdUntil && performance.now() > this.holdUntil) {
      this.latched = !this.latched;
      this.holdUntil = 0;
    }
    i.jump = this.jump;
    this.jump = false;
    i.held = this.held || this.keys.has("Space");
    i.sprint =
      this.sprint ||
      this.latched ||
      this.keys.has("ShiftLeft") ||
      this.keys.has("ShiftRight");
    i.lookX = this.lx;
    i.lookY = this.ly;
    this.lx = this.ly = 0;
    const pads = navigator.getGamepads?.();
    let down = false;
    if (pads)
      for (let k = 0; k < pads.length; k++) {
        const p = pads[k];
        if (!p || p.mapping !== "standard") continue;
        const x = p.axes[0] || 0,
          y = p.axes[1] || 0,
          u = p.axes[2] || 0,
          v = p.axes[3] || 0;
        const m = curve(x, y, M.padDead),
          l = (curve(u, v, M.padDead) * M.padLook) / 60;
        if (m) {
          i.a = x * m;
          i.b = -y * m;
        }
        i.lookX += u * l;
        i.lookY += v * l;
        down = p.buttons[0]?.pressed ?? false;
        i.held ||= down;
        i.jump ||= down && !this.padDown;
        i.sprint ||= p.buttons[10]?.pressed || p.buttons[5]?.pressed;
        break;
      }
    this.padDown = down;
    return i;
  }
  constructor(canvas: HTMLCanvasElement, toggle: () => void) {
    const ui = document.createElement("section");
    ui.innerHTML = `<div id="pad"><span></span></div>
 <button id="lantern" aria-label="Hand lantern" aria-pressed="false"><svg viewBox="0 0 32 32"><path d="M8 11H24L22 25H10ZM6 11L16 5L26 11M12 28H20M16 16V20"/></svg></button>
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
    let tap = -Infinity,
      tx = 0,
      ty = 0;
    let lock: WakeLockSentinel | undefined;
    const wake = async () => {
      try {
        if (!lock || lock.released)
          lock = await navigator.wakeLock?.request("screen");
      } catch {}
    };
    const carry = () =>
      ui
        .querySelector("#lantern")!
        .setAttribute("aria-pressed", String((this.lantern = !this.lantern)));
    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement && e.code !== "F1") return;
      ui.hidden = true;
      if (e.code === "F1") {
        e.preventDefault();
        if (!e.repeat) toggle();
      }
      if (e.code === "KeyL" && !e.repeat) carry();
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
      if (action === "lantern") carry();
      if (action === "jump") this.jump = this.held = true;
      if (touch && action === "look") {
        const now = performance.now();
        if (now - tap < M.tap && Math.hypot(x - tx, z - ty) < 45)
          this.holdUntil = now + M.hold;
        tap = now;
        tx = x;
        ty = z;
      }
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
        const scale =
          e.pointerType === "touch"
            ? M.touch * (0.76 + Math.min(0.8, Math.hypot(dx, dy) / 32))
            : M.mouse;
        this.lx += dx * scale;
        this.ly += dy * scale * 0.8;
        if (Math.hypot(e.clientX - tx, e.clientY - ty) > 15) {
          this.holdUntil = 0;
          tap = -Infinity;
        }
        p.x = e.clientX;
        p.z = e.clientY;
      }
      if (p.action === "move") {
        const l =
          M.stick / (curve(dx / M.stick, dy / M.stick, M.dead) || 1e-20);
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
      if (p?.action === "look") this.holdUntil = 0;
      if (p?.action === "jump") this.held = false;
      if (p?.action === "move") center();
      if (p?.action === "sprint") this.sprint = false;
      pointers.delete(e.pointerId);
    };
    const reset = () => {
      pointers.clear();
      this.lx = this.ly = this.holdUntil = 0;
      tap = -Infinity;
      this.latched = this.held = false;
      this.keys.clear();
      this.sprint = this.jump = false;
      center();
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", reset);
    const regain = () => {
      if (!document.hidden && lock) void wake();
    };
    document.addEventListener("visibilitychange", regain);
    window.addEventListener("pageshow", regain);
    document.addEventListener("resume", regain);
    document.addEventListener("visibilitychange", reset);
    window.addEventListener("lostpointercapture", up);
    window.addEventListener("orientationchange", reset);
    canvas.oncontextmenu = (e) => e.preventDefault();
  }
}

function curve(x: number, y: number, dead: number) {
  const n = Math.sqrt(x * x + y * y);
  return n > dead ? ((Math.min(1, n) - dead) / (1 - dead)) ** 1.32 / n : 0;
}
