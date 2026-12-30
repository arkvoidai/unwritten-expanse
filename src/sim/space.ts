export type Solid = { x: number; z: number; bottom: number; top: number } & (
  | { kind: "box"; halfX: number; halfZ: number }
  | { kind: "cylinder"; radius: number }
);
// Horizontal hash. Queries return existing handles or segment fractions.
export class Space {
  cells = new Map<number, Solid[]>();
  private empty: Solid[][] = [];
  addCollider(c: Solid) {
    const w = c.kind === "box" ? c.halfX : c.radius,
      d = c.kind === "box" ? c.halfZ : c.radius;
    for (let i = Math.floor((c.x - w) / 4); i <= Math.floor((c.x + w) / 4); i++)
      for (
        let j = Math.floor((c.z - d) / 4);
        j <= Math.floor((c.z + d) / 4);
        j++
      ) {
        const k = i * 4096 + j,
          b = this.cells.get(k) ?? this.empty.pop() ?? [];
        b.push(c);
        this.cells.set(k, b);
      }
    return c;
  }
  removeCollider(c: Solid) {
    const w = c.kind === "box" ? c.halfX : c.radius,
      d = c.kind === "box" ? c.halfZ : c.radius;
    for (let x = Math.floor((c.x - w) / 4); x <= Math.floor((c.x + w) / 4); x++)
      for (
        let z = Math.floor((c.z - d) / 4);
        z <= Math.floor((c.z + d) / 4);
        z++
      ) {
        const key = x * 4096 + z,
          b = this.cells.get(key);
        if (!b) continue;
        const i = b.indexOf(c);
        if (i >= 0) {
          for (let j = i + 1; j < b.length; j++) b[j - 1] = b[j];
          b.pop();
        }
        if (!b.length) {
          this.cells.delete(key);
          this.empty.push(b);
        }
      }
  }
  queryCapsule(x: number, y: number, z: number, r: number, h: number) {
    let best: Solid | undefined;
    for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++)
      for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++) {
        const b = this.cells.get(i * 4096 + j);
        if (!b) continue;
        for (let k = 0; k < b.length; k++) {
          const c = b[k];
          if (c.top <= y || c.bottom >= y + h) continue;
          const dx = Math.abs(x - c.x),
            dz = Math.abs(z - c.z);
          const q =
            c.kind === "box"
              ? Math.max(0, dx - c.halfX) ** 2 + Math.max(0, dz - c.halfZ) ** 2
              : Math.max(0, Math.sqrt(dx * dx + dz * dz) - c.radius) ** 2;
          const v = Math.max(0, y + r - c.top, c.bottom - y - h + r);
          if (q + v * v < r * r && (!best || best.top < c.top)) best = c;
        }
      }
    return best;
  }
  queryRay(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    r = 0,
  ) {
    let hit = 1;
    for (
      let i = Math.floor((Math.min(x, x + dx) - r) / 4);
      i <= Math.floor((Math.max(x, x + dx) + r) / 4);
      i++
    )
      for (
        let j = Math.floor((Math.min(z, z + dz) - r) / 4);
        j <= Math.floor((Math.max(z, z + dz) + r) / 4);
        j++
      ) {
        const b = this.cells.get(i * 4096 + j);
        if (!b) continue;
        for (let k = 0; k < b.length; k++) {
          const c = b[k],
            u = x - c.x,
            v = z - c.z;
          let lo = 0,
            hi = hit;
          if (!dy) {
            if (y < c.bottom - r || y > c.top + r) continue;
          } else {
            const a = (c.bottom - r - y) / dy,
              t = (c.top + r - y) / dy;
            lo = Math.max(lo, Math.min(a, t));
            hi = Math.min(hi, Math.max(a, t));
          }
          if (c.kind === "cylinder") {
            const a = dx * dx + dz * dz,
              b = u * dx + v * dz,
              q = u * u + v * v - (c.radius + r) ** 2,
              D = b * b - a * q;
            if (D < 0 || (!a && q > 0)) continue;
            if (a) {
              lo = Math.max(lo, (-b - Math.sqrt(D)) / a);
              hi = Math.min(hi, (-b + Math.sqrt(D)) / a);
            }
          } else {
            const w = c.halfX + r,
              d = c.halfZ + r;
            if ((!dx && Math.abs(u) > w) || (!dz && Math.abs(v) > d)) continue;
            if (dx) {
              lo = Math.max(lo, -u / dx - w / Math.abs(dx));
              hi = Math.min(hi, -u / dx + w / Math.abs(dx));
            }
            if (dz) {
              lo = Math.max(lo, -v / dz - d / Math.abs(dz));
              hi = Math.min(hi, -v / dz + d / Math.abs(dz));
            }
          }
          if (lo <= hi) hit = lo;
        }
      }
    return hit;
  }
}
