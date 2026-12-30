import { Shape } from "../../../sim/botany";
import { random } from "../../../sim/height";
export function cover(k: number, level = 0) {
  const m = new Shape(),
    r = random(901 + k);
  for (let i = 0; i < ([14, 12, 6, 7, 12][k - 5] ?? [24, 10, 4][level]); i++) {
    const a = i * 2.4,
      t = r(),
      x = Math.cos(a) * t,
      z = Math.sin(a) * t;
    switch (k) {
      case 5:
        m.card(
          [x * 0.53, -0.06, z * 0.53],
          a,
          1.2,
          1.4 - t * 0.72,
          16,
          0.94,
          0.34,
        );
        break;
      case 6:
        m.card([0, -0.02, 0], a, 0.26, 0.65 - t * 0.43, 15, 1.2, 0.61);
        break;
      case 7:
      case 9: {
        const w = k === 7 ? 0.34 : 0.078;
        m.card(
          [x * 0.47, 0.036, z * 0.47],
          a,
          w,
          0.014,
          k === 7 ? 14 : 8,
          0.72,
          w,
        );
        break;
      }
      case 8: {
        const h = 0.22 + r() * 0.38,
          X = x * 0.34,
          Z = z * 0.34;
        m.tube([X, -0.04, Z], [X, h, Z], 0.007, 0.004, 3, 6);
        for (let j = 0; j < 5; j++)
          m.card(
            [X, h, Z],
            j * 1.257,
            0.048,
            0.029,
            9 + Math.floor(i / 3),
            1.3,
            0.056,
          );
        break;
      }
      default: {
        const w = [0.015, 0.023, 0.034][level],
          h = 0.17 + 0.32 * r(),
          s = Math.sin(a),
          c = Math.cos(a);
        const b = m.positions.length / 3;
        for (const j of [-1, 1, 0]) {
          const tip = j === 0;
          m.vertex(
            [
              x * 0.38 + (tip ? 0.082 : c * j * w),
              tip ? h : -0.054,
              z * 0.38 + (tip ? s * 0.13 : s * j * w),
            ],
            [c * 0.48, 0.89, s * 0.48],
            0.5,
            tip ? 0.1 : 0.92,
            6,
            tip ? 1.18 : 0.46,
            tip ? 1 : 0,
          );
        }
        m.indices.push(b, b + 1, b + 2);
      }
    }
  }
  return m;
}
