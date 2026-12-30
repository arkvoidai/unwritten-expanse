import { random } from "./height";
import { heights } from "./ecology";
export type Point = [number, number, number];
export class Shape {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  uvs: number[] = [];
  indices: number[] = [];
  vertex(
    p: Point,
    n: Point,
    u: number,
    v: number,
    tile: number,
    tone: number,
    weight: number,
  ) {
    this.positions.push(...p);
    this.normals.push(...n);
    this.colors.push(tone, tone, tone, weight);
    this.uvs.push(
      ((tile % 8) + 0.014 + 0.972 * u) / 8,
      1 - ((tile >> 3) + 0.014 + 0.972 * v) / 8,
    );
  }
  // Branch tubes follow their local tangent, including near-horizontal spans.
  tube(a: Point, b: Point, w: number, end: number, sides: number, tile = 0) {
    const start = this.positions.length / 3,
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      yaw = Math.atan2(dx, dz),
      pitch = Math.atan2(dy, Math.hypot(dx, dz));
    for (let i = 0; i <= sides; i++) {
      const t = (i * Math.PI * 2) / sides,
        c = Math.cos(t),
        s = Math.sin(t);
      const n: Point = [
        Math.cos(yaw) * c - Math.sin(yaw) * s * Math.sin(pitch),
        s * Math.cos(pitch),
        -Math.sin(yaw) * c - Math.cos(yaw) * s * Math.sin(pitch),
      ];
      for (const p of [a, b]) {
        const r = p === a ? w : end;
        this.vertex(
          [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r],
          n,
          i / sides,
          p === a ? 1 : 0,
          tile,
          0.87,
          Math.max(0, p[1] / 17),
        );
      }
      const j = start + i * 2;
      if (i) this.indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
    }
  }
  card(
    p: Point,
    a: number,
    w: number,
    h: number,
    tile: number,
    tone: number,
    drop = 0,
    steps = 1,
  ) {
    const base = this.positions.length / 3,
      c = Math.cos(a),
      s = Math.sin(a);
    for (let i = 0; i <= steps; i++)
      for (const sign of [-1, 1]) {
        const t = i / steps,
          u = w * 0.5 * sign,
          bend = drop * t;
        const nx = c * sign * 0.48 - s * 0.52,
          nz = s * sign * 0.48 + c * 0.52;
        this.vertex(
          [p[0] + u * c - s * bend, p[1] + t * h, p[2] + u * s + c * bend],
          [nx, 0.7, nz],
          sign === 1 ? 1 : 0,
          1 - t,
          tile,
          tone * (0.71 + 0.29 * t),
          t,
        );
        const j = base + 2 * i;
        if (i && sign === 1)
          this.indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
      }
  }
}
export const widths = [8, 10, 12, 6, 11];
export function tree(k: number, v: number, level: number) {
  const m = new Shape(),
    r = random(41 + k * 341 + v * 7),
    H = heights[k],
    bamboo = k === 3;
  if (level >= 2) {
    const planes = level === 3 ? 2 : 3;
    for (let i = 0; i < planes; i++)
      m.card(
        [0, -0.38, 0],
        (i * Math.PI) / planes,
        widths[k],
        H * 1.26,
        24 + k * 8 + ((v * 3 + Math.round((i * 4) / planes)) % 8),
        1,
        0,
        level === 2 ? 17 : 1,
      );
    return m;
  }
  const fine = level === 0,
    stems = bamboo ? 4 : 1;
  for (let stem = 0; stem < stems; stem++) {
    const ox = stem ? (r() - 0.5) * 1.65 : 0,
      oz = stem ? (r() - 0.5) * 1.65 : 0;
    const bend = (k === 4 ? 2.45 : bamboo ? 1.35 : 0.48) * (r() - 0.46) * 2,
      phase = r() * 6;
    function point(t: number): Point {
      return [
        ox +
          bend * t * t +
          (k === 4 ? 0.6 : 0.08) * Math.sin(t * 7 + phase) * t,
        H * t,
        oz + 0.18 * Math.sin(t * 5 + phase) * t,
      ];
    }
    const steps = bamboo ? 15 : 12,
      rad = bamboo ? 0.082 : 0.29;
    for (let i = 0; i < steps; i++) {
      const a = point(i / steps),
        b = point((i + 1) / steps);
      if (!i) a[1] = -0.62;
      const w = rad * (1 - (0.89 * i) / steps);
      m.tube(a, b, w, w - (rad * 0.89) / steps, fine ? 8 : 4, bamboo ? 4 : 0);
      if (bamboo && fine)
        m.tube(b, [b[0], b[1] + 0.045, b[2]], w * 1.12, w * 1.12, 6, 5);
    }
    function branch(
      a: Point,
      yaw: number,
      len: number,
      depth: number,
      up: number,
    ) {
      const b: Point = [
        a[0] + Math.cos(yaw) * len,
        a[1] + up * len,
        a[2] + Math.sin(yaw) * len,
      ];
      if (depth || !bamboo || fine) m.tube(a, b, 0.027 * len, 0.013 * len, 4);
      if (depth) {
        for (const sign of [-1, 1])
          branch(
            b,
            yaw + sign * (0.35 + r() * 0.72),
            len * 0.54,
            depth - 1,
            up * 0.4 + 0.24 + r() * 0.32,
          );
      }
      if (!depth || k === 0) {
        const w = bamboo ? 1.15 : k === 2 ? 2.85 : k === 0 ? 1.32 : 2.13;
        for (let i = 0; i < (fine ? 4 : bamboo ? 5 : 2); i++)
          m.card(
            [b[0], b[1] - w * 0.32, b[2]],
            yaw + i * 1.58 + r() * 0.34,
            w,
            w * (0.48 + 0.33 * r()),
            bamboo ? 3 : k === 2 ? 2 : 1,
            0.8 + (0.41 * b[1]) / H + r() * 0.12,
            bamboo ? 0.63 : 0.15 + 0.58 * r(),
          );
      }
    }
    const count = bamboo ? (fine ? 21 : 13) : fine ? 47 : 30;
    for (let i = 0; i < count; i++) {
      const t =
        (k === 0 ? 0.216 : k === 1 ? 0.4 : 0.48) +
        ((k === 0 ? 0.77 : k === 1 ? 0.58 : 0.5) * i) / count;
      const length =
        (0.75 + 0.4 * r()) *
        (bamboo
          ? 0.76
          : k === 0
            ? 0.26 + 1.72 * (1 - t)
            : k === 2
              ? 1.94
              : 1.7) *
        Math.min(1, (1.1 - t) * 5);
      branch(
        point(t),
        i * 2.399 + phase,
        length,
        bamboo ? 0 : fine ? 2 : 1,
        k === 0 ? -0.14 : k === 2 ? 0.55 : 0.14,
      );
    }
  }
  return m;
}
