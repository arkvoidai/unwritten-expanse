import type { Tier } from "../config/quality";
export const names = ["neutral", "dawn", "day", "night"] as const;
export const size = 16;
export const clamp = (v: number) => Math.min(1, Math.max(0, v));
const gains = [
  [0, 0, 0],
  [0.044, 0.008, -0.025],
  [0.006, 0.009, 0.012],
  [-0.022, 0, 0.024],
];
// Blue slices along X, red within a slice, green down Y.
export function bake(index: number) {
  const values = new Uint8Array(size ** 3 * 4);
  let i = 0;
  for (let g = 0; g < size; g++)
    for (let b = 0; b < size; b++)
      for (let r = 0; r < size; r++) {
        for (const [c, n] of [r, g, b].entries()) {
          const x = n / (size - 1),
            shadows = index ? [-0.012, 0, 0.019][c] : 0;
          const y =
            x + x * (1 - x) * ((1 - x) * shadows + x * gains[index][c]) * 2;
          values[i++] = Math.round(255 * clamp(y));
        }
        values[i++] = 255;
      }
  return values;
}
export function weights(light: number, daylight: number) {
  const sun = clamp(light),
    noon = clamp(daylight);
  return [sun * (1 - noon), sun * noon, 1 - sun];
}
export const exposure = (x: number) =>
  Math.max(0.96, Math.min(1.06, 1 + (x - 1.05) * 0.35));
export const dither = (n: number) => (clamp(n) - 0.5) / 255;
export const passes = [
  "tone",
  "grade",
  "bloom",
  "ao",
  "aa",
  "lens",
  "grain",
  "dof",
  "fringe",
  "dither",
] as const;
export type Pass = (typeof passes)[number];
export const sacrifice = ["grain", "dof", "ao", "bloom", "aa"] as const;
export function plan(
  tier: Tier,
  phone: boolean,
  hdr: boolean,
  depth: boolean,
  samples: number,
) {
  const desktop = !phone && (tier === "high" || tier === "ultra");
  const ao = depth && tier !== "low" ? (desktop ? 0.5 : 0.25) : 0;
  return {
    ao,
    msaa: desktop && hdr && samples >= 4 ? 4 : 1,
    desktop,
    defaults: {
      tone: true,
      grade: true,
      bloom: hdr,
      ao: !!ao,
      aa: true,
      lens: true,
      grain: desktop,
      dof: !!ao,
      fringe: false,
      dither: true,
    },
  };
}
export function enabled(p: Pass, lost: number) {
  return (
    sacrifice.indexOf(p as (typeof sacrifice)[number]) < 0 ||
    sacrifice.indexOf(p as (typeof sacrifice)[number]) >= lost
  );
}
