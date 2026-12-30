import { Grove, heights, stride } from "../../../sim/ecology";
import { Space, Solid } from "../../../sim/space";
export class Trunks {
  space = new Space();
  active = Array.from({ length: 1024 }, () => [] as Solid[]);
  constructor(readonly data: Grove) {}
  sync(t: number, near: boolean) {
    const list = this.active[t];
    if (!near) {
      while (list.length) this.space.removeCollider(list.pop()!);
      return;
    }
    if (list.length) return;
    const { plants: p, offsets: o } = this.data;
    for (let i = o[t] * stride; i < o[t + 1] * stride; i += stride) {
      const x = p[i],
        y = p[i + 1],
        z = p[i + 2],
        s = p[i + 3],
        k = p[i + 5];
      if (k > 4 && k < 10) continue;
      list.push(
        this.space.addCollider(
          k === 10
            ? {
                x,
                z,
                bottom: y - 0.13,
                top: y + 0.41 * s,
                kind: "box",
                halfX: 2.1 * s,
                halfZ: 0.23 * s,
              }
            : {
                kind: "cylinder",
                x,
                z,
                bottom: y - s,
                top: y + s * (k === 11 ? 0.85 : heights[k] * 0.74),
                radius: s * (k === 11 ? 0.78 : k === 3 ? 0.1 : 0.28),
              },
        ),
      );
    }
  }
}
