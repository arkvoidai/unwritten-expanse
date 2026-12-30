import { M } from "../game/config/movement";
import type { Ground } from "./motion";
import type { Space } from "./space";
export class Boom {
  fraction = 1;
  x = 0;
  y = 0;
  z = 0;
  cast(
    g: Ground,
    space: Space,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    dt: number,
  ) {
    let limit = space.queryRay(x, y, z, dx, dy, dz, M.probe);
    for (let j = 1; j <= 48 && j / 48 <= limit; j++) {
      const t = j / 48,
        a = x + t * dx,
        b = z + t * dz,
        r = M.probe;
      if (
        y + t * dy <
        Math.max(g(a, b), g(a + r, b), g(a - r, b), g(a, b + r), g(a, b - r)) +
          r
      ) {
        limit = (j - 1) / 48;
        break;
      }
    }
    const desired = limit === 1 ? 1 : Math.max(0, limit - 0.065);
    this.fraction = Math.min(
      limit,
      this.fraction +
        (desired - this.fraction) *
          (1 - Math.exp(-dt * (desired < this.fraction ? M.pull : M.push))),
    );
    this.x = x + dx * this.fraction;
    this.z = z + dz * this.fraction;
    this.y = Math.max(g(this.x, this.z) + M.probe, y + dy * this.fraction);
  }
}
