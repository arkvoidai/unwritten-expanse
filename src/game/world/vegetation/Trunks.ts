import { Grove, heights, stride } from "../../../sim/ecology";
import { Space } from "../../../sim/space";

// Reuse collider objects even when reversing direction across a tile edge.
type Handle = {
  kind: "cylinder" | "box";
  x: number;
  z: number;
  bottom: number;
  top: number;
  radius: number;
  halfX: number;
  halfZ: number;
};
function handle(): Handle {
  return {
    kind: "cylinder",
    x: 0,
    z: 0,
    bottom: 0,
    top: 0,
    radius: 0,
    halfX: 0,
    halfZ: 0,
  };
}
export class Trunks {
  space = new Space();
  active = Array.from({ length: 1024 }, () => [] as Handle[]);
  private pool = Array.from({ length: 3200 }, handle);
  private loaded = new Uint8Array(1024);
  private cursor = -1;
  constructor(readonly data: Grove) {}
  // The streaming queue finishes a tile before advancing to the next one.
  sync(t: number, near: boolean) {
    if (this.loaded[t] === +near) return true;
    const list = this.active[t];
    if (!near) {
      for (let j = 0; list.length && j < 24; j++) {
        const c = list.pop()!;
        this.space.removeCollider(c);
        this.pool.push(c);
      }
      if (list.length) return false;
      this.loaded[t] = 0;
      return true;
    }
    const { plants: p, offsets: o } = this.data;
    if (this.cursor < 0) this.cursor = o[t];
    const end = Math.min(o[t + 1], this.cursor + 48);
    for (; this.cursor < end; this.cursor++) {
      const i = this.cursor * stride,
        k = p[i + 5];
      if (k > 4 && k < 10) continue;
      const y = p[i + 1],
        s = p[i + 3],
        c = this.pool.pop() ?? handle();
      c.x = p[i];
      c.z = p[i + 2];
      if (k === 10) {
        c.kind = "box";
        c.bottom = y - 0.13;
        c.top = y + 0.41 * s;
        c.halfX = 2.1 * s;
        c.halfZ = 0.23 * s;
      } else {
        c.kind = "cylinder";
        c.bottom = y - s;
        c.top = y + s * (k === 11 ? 0.85 : heights[k] * 0.74);
        c.radius = s * (k === 11 ? 0.78 : k === 3 ? 0.1 : 0.28);
      }
      this.space.addCollider(c);
      list.push(c);
    }
    if (this.cursor < o[t + 1]) return false;
    this.cursor = -1;
    this.loaded[t] = 1;
    return true;
  }
}
