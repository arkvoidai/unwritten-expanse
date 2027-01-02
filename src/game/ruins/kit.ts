import { random } from "../../sim/relief.ts";
import type { Solid } from "../../sim/space";
import { plans, type Site } from "./sites.ts";
export type Block = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  lean: number;
  kind: number;
  tone: number;
  offset: number;
  module: string;
  group: number;
};
export function compose(s: Site) {
  const blocks: Block[] = [],
    plants: {
      x: number;
      y: number;
      z: number;
      row: number;
      rise: number;
      width: number;
      yaw: number;
    }[] = [];
  const growth = s.age * (0.4 + s.wet);
  plans[s.plan].modules.forEach(([module, X, Y, Z, q], group) => {
    const r = random(s.seed + group * 419),
      green = random(s.seed + group * 317 + 1),
      a = (q * Math.PI) / 2,
      c = Math.cos(a),
      t = Math.sin(a);
    const point = (x: number, y: number, z: number) => ({
      x: s.x + X + x * c + z * t,
      y: s.y + Y + y,
      z: s.z + Z + z * c - x * t,
    });
    function plant(
      x: number,
      y: number,
      z: number,
      row: number,
      rise: number,
      width: number,
      yaw = 0,
    ) {
      plants.push({ ...point(x, y, z), row, rise, width, yaw: a + yaw });
    }
    function add(
      x: number,
      b: number,
      z: number,
      w: number,
      h: number,
      d: number,
      kind = 0,
      yaw = 0,
      lean = 0,
    ) {
      const p = point(x, b + h / 2, z);
      blocks.push({
        ...p,
        w,
        h,
        d,
        kind,
        yaw: a + yaw,
        lean,
        tone: 0.84 + 0.28 * r(),
        offset: r(),
        module,
        group,
      });
      if (h > 0.46 && d > 0.3 && green() < growth) {
        for (let i = 0; i < 3; i++) {
          const u = (green() - 0.5) * w * 0.77,
            v = -d * 0.5 - 0.045;
          plant(
            x + u * Math.cos(yaw) + v * Math.sin(yaw),
            b + h - 0.02,
            z + v * Math.cos(yaw) - u * Math.sin(yaw),
            3,
            -Math.min(h + 0.15, 0.4 + green() * 1.55),
            0.34 + green() * 0.5,
            yaw,
          );
        }
      }
    }
    const sides = [-1, 1];
    const damage = s.damage;
    const tilt = (r() - 0.5) * 0.28 * damage;
    const pillar = (x: number, height: number, cut = false) => {
      add(x, -0.16, 0, 1.94, 0.5, 1.88, 1);
      add(x, 0.34, 0, 1.59, 0.22, 1.55);
      const lost = cut ? Math.floor(damage * 4) : 0;
      const h = (height - 0.96) / 4;
      for (let j = 0; j < 4; j++) {
        const shade = r() > 0.83 ? 4 : 0;
        if (j < 4 - lost)
          add(
            x + tilt * (j + 0.5) * h,
            0.56 + j * h,
            0,
            1.22 - j * 0.032,
            h - 0.012,
            1.2,
            shade,
            0,
            tilt,
          );
        else {
          r();
          r();
        }
      }
      if (lost >= 2)
        add(x + Math.sign(X) * 0.65, -0.065, -1.96, h, 1.04, 1.16, 0, 0.18);
      if (!lost)
        add(x + tilt * (height - 0.96), height - 0.4, 0, 1.76, 0.4, 1.68, 1);
    };
    switch (module) {
      case "wall":
      case "boundary":
      case "battered": {
        const rows = module === "boundary" ? 2 : 8;
        const cut = Array.from({ length: 8 }, (_, j) =>
          Math.floor(damage * (1 + r() * 3 + 2 * Math.cos(j * 0.93) ** 2)),
        );
        for (let j = 0; j < rows; j++)
          for (let k = 0; k < 7 + (j % 2); k++) {
            const edge = j % 2 && (k === 0 || k === 7),
              w = edge ? 0.7 : 1.4;
            const x =
              (k - 3 - (j % 2) * 0.5) * 1.4 +
              (edge ? (k === 0 ? 0.35 : -0.35) : 0);
            const depth = module === "battered" ? 2.2 - j * 0.16 : 1.06;
            const soot = r() < 0.08 ? 4 : 0,
              sink = 0.1 * damage * Math.sin(x * 0.48);
            if (j < Math.max(1, rows - cut[k]))
              add(
                x,
                -0.19 + j * 0.68 + sink,
                (r() - 0.5) * 0.045,
                w - 0.024,
                0.665,
                depth,
                soot,
              );
            else {
              r();
              r();
              r();
            }
          }
        break;
      }
      case "gate":
      case "arch":
        for (const side of sides) {
          pillar(side * 2.65, 4.55);
          if (module === "arch")
            for (let j = 0; j < 4; j++)
              add(
                side * (2.44 - j * 0.44),
                4.55 + j * 0.38,
                0,
                1.9,
                0.375,
                1.55,
                j === 3 ? 1 : 0,
              );
        }
        add(
          0,
          module === "gate" ? 4.55 : 6.07,
          0,
          module === "gate" ? 7.85 : 4.6,
          0.94,
          1.54,
          0,
        );
        if (module === "gate") {
          add(0, 5.49, 0, 7.25, 0.24, 1.27, 1);
          add(0, 4.73, -0.8, 3.32, 0.58, 0.105, 3);
          for (let i = 0; i < 10; i++)
            plant(
              -3.4 + i * 0.19,
              5.47,
              -0.83,
              3,
              -(0.62 + green() * 2) * growth,
              0.56,
            );
        }
        break;
      case "pillar":
        pillar(0, 5.2, true);
        break;
      case "fallen":
        add(0, -0.09, 0, 4.2, 1.1, 1.13, 0, 0.07 + damage * 0.17);
        break;
      case "paving":
        for (let i = -3; i <= 3; i++)
          for (let j = -3; j <= 3; j++) {
            const x = i * 1.52,
              z = j * 1.52,
              root = Math.max(0, 1 - Math.hypot(x + 4, z + 2) / 2.3);
            add(
              x,
              -0.2,
              z,
              1.495,
              0.29 + 0.16 * root - 0.06 * damage * Math.cos(i + j),
              1.495,
              Math.abs(i) + Math.abs(j) < 3 ? 5 : 1,
            );
            if (green() < growth * 0.7)
              plant(x + 0.76, 0.05, z, 4, 0.27, 0.4, green() * 6);
          }
        break;
      case "stair":
        for (let i = 0; i < 12; i++)
          for (let j = -2; j <= 2; j++) {
            const broken = Math.abs(j) === 2 && r() < damage * 0.44;
            if (!broken)
              add(
                j * 1.2,
                -0.16,
                i * 0.52 + 0.26,
                1.188,
                0.36 + i * 0.2 - (j === 0 ? 0.025 : 0),
                0.515,
                i % 4 === 0 ? 1 : 0,
              );
            else {
              r();
              r();
            }
          }
        break;
      case "plinth":
        for (let j = 0; j < 4; j++)
          add(0, -0.18 + j * 0.645, 0.24, 9.8, 0.644, 4, 1);
        break;
      case "tower":
      case "cistern": {
        const small = module === "cistern",
          count = small ? 12 : 24,
          radius = small ? 1.42 : 4.45;
        for (let j = 0; j < count; j++) {
          const angle = (j * Math.PI * 2) / count;
          if (!small && Math.cos(angle) < -0.92) continue;
          const tall = small
            ? 2
            : Math.max(
                1,
                8 -
                  Math.floor(
                    damage * (r() * 4 + 6 * (0.5 + 0.5 * Math.sin(angle * 3))),
                  ),
              );
          for (let k = 0; k < tall; k++)
            add(
              Math.sin(angle) * radius,
              -0.16 + k * 0.62,
              Math.cos(angle) * radius,
              radius * 2 * Math.tan(Math.PI / count),
              0.61,
              small ? 0.46 : 1.05,
              k === 0 ? 1 : 0,
              angle,
            );
        }
        if (small) add(0, -0.05, 0, 1.75, 0.23, 1.75, 5);
        break;
      }
      case "aqueduct":
      case "pier":
        for (const x of module === "pier" ? [0] : [-6, 0, 6]) {
          for (let i = 0; i < 8; i++)
            add(
              x,
              i * 0.86 - 0.15,
              0,
              2.05 - i * 0.09,
              0.848,
              2 - i * 0.06,
              i % 3 === 0 ? 1 : 0,
            );
          add(x, 6.73, 0, 2.68, 0.51, 2.25);
        }
        if (module === "aqueduct") {
          add(-3, 7.24, 0, 8.5, 0.82, 1.8);
          add(6, 7.24, 0, 2.9, 0.82, 1.8);
        }
        break;
      case "span":
      case "lintel":
        add(0, 0, 0, 6.4, 0.82, 1.8);
        break;
      case "statue":
      case "stele":
        add(0, -0.15, 0, 2.8, 0.47, 1.73, 1);
        add(0, 0.32, 0, 2.34, 0.32, 1.49);
        if (module === "stele") {
          add(0, 0.64, 0, 1.93, 3.36, 0.76, 1);
          add(0, 0.94, -0.405, 1.54, 2.78, 0.11, 2);
          add(0, 4, 0, 2.25, 0.24, 1);
        }
        break;
      case "rubble":
      case "slabs":
        for (let i = 0; i < (module === "rubble" ? 26 : 5); i++) {
          const size =
            module === "rubble" ? 0.17 + r() * 0.55 : 1.12 + r() * 0.52;
          add(
            (r() - 0.5) * 2.4,
            -0.06,
            (r() - 0.5) * 2.5,
            size,
            size * (0.32 + r() * 0.47),
            size * 0.79,
            i % 3 === 0 ? 1 : 0,
            r() * 3,
          );
        }
        break;
      case "sapling":
        add(0, -0.06, 0, 0.19, 2.98, 0.16, 6, 0, 0.12);
        for (let i = 0; i < 7; i++) {
          add(0, 0.12, 0, 0.14, 0.19, 2.35, 6, i * 0.45);
          plant(0.3, 1.75 + green() * 0.58, 0, 2, 1 + green(), 1.72, i * 0.95);
        }
        break;
    }
    if (module !== "paving")
      for (let j = 0; j < growth * 12; j++) {
        const u = (green() - 0.5) * 2.6;
        plant(
          u,
          0.015,
          -0.92 - green() * 0.36,
          2,
          0.32 + green() * 0.78,
          0.91,
          green() * 2,
        );
        if (module === "wall" || module === "battered")
          plant(u * 3, 0.02, -1.19, 4, 0.34, 0.61, green() * 3);
      }
  });
  return { blocks, plants };
}
export function proxies(blocks: Block[]) {
  const out: Solid[] = [];
  for (const b of blocks) {
    const c = Math.abs(Math.cos(b.yaw)),
      t = Math.abs(Math.sin(b.yaw));
    const x = b.w * c + b.d * t,
      z = b.w * t + b.d * c;
    if (b.kind === 6 && b.h < 0.5) continue;
    out.push({
      kind: "box",
      x: b.x,
      z: b.z,
      frame: {
        c: Math.cos(b.yaw),
        s: Math.sin(b.yaw),
        w: (b.w + Math.abs(b.lean * b.h)) * 0.5,
        d: b.d * 0.5,
        ramp: b.module === "stair",
      },
      halfX: x * 0.5 + c * Math.abs(b.lean * b.h * 0.5),
      halfZ: z * 0.5 + t * Math.abs(b.lean * b.h * 0.5),
      bottom: b.y - b.h * 0.5,
      top: b.y + b.h * 0.5,
    });
  }
  return out;
}
// Decimetre standing heights on a half-metre grid. -32768 marks an obstruction.
export function navigation(site: Site, solids: Solid[]) {
  const grid = new Int16Array(41 * 41);
  for (let j = 0; j < 41; j++)
    for (let i = 0; i < 41; i++) {
      let y = 0;
      for (const b of solids)
        if (
          b.kind === "box" &&
          Math.abs(site.x + i / 2 - 10 - b.x) <= b.halfX + 0.18 &&
          Math.abs(site.z + j / 2 - 10 - b.z) <= b.halfZ + 0.18 &&
          b.bottom - site.y <= y + 1.76
        )
          y = Math.max(y, b.top - site.y);
      grid[j * 41 + i] = y > 2.6 ? -32768 : Math.round(y * 10);
    }
  return grid;
}
