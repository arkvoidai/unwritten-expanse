import type { Water } from "./water";
import { Heightfield, clamp, noise, random, spawn } from "./height.ts";
export const species = [
  "veilFir",
  "stonePine",
  "cloudOak",
  "reedBamboo",
  "crookedPine",
  "brush",
  "fern",
  "moss",
  "flower",
  "litter",
  "log",
  "karst",
];
export const heights = [15, 13, 10, 10, 7, 1.25, 0.73, 0.14, 0.42, 0.07, 1, 1];
export const stride = 10,
  side = 32,
  tileSize = 128;
export type Grove = { plants: Float32Array; offsets: Uint32Array };
export function tile(x: number, z: number) {
  return Math.floor(x / 128 + 16) + 32 * Math.floor(z / 128 + 16);
}
export function treeType(h: Heightfield, x: number, z: number, ticket: number) {
  const y = h.at(x, z),
    s = h.slope(x, z),
    wet = h.moisture(x, z);
  if (
    y > 555 ||
    s > 0.79 ||
    wet < 0.14 ||
    h.flow(x, z) > 0.39 ||
    Math.hypot(x, z - spawn) < 11 ||
    (Math.abs(x) < 6 && Math.abs(z - spawn) < 60)
  )
    return -1;
  const edge = noise(x / 66, z / 57) + 0.33 * noise(z / 19, x / 17);
  const bank = Math.max(
    h.flow(x + 4, z),
    h.flow(x - 4, z),
    h.flow(x, z + 4),
    h.flow(x, z - 4),
  );
  if (
    ticket >
    clamp(
      (0.25 + wet + 0.4 * h.forest(x, z)) * (0.49 + edge * 0.75 + bank * 0.16),
    ) *
      clamp((555 - y) / 85)
  )
    return -1;
  if (s > 0.62) return 4;
  if (y < 290 && s < 0.44 && wet > 0.46 && noise(x / 42 + 21, z / 44) > 0.35)
    return 3;
  if (y < 310 && wet > 0.34 && noise(z / 39, x / 33 + 13) > 0.04) return 2;
  return noise(z / 36 + 9, x / 42) + wet * 0.45 > 0.14 ? 0 : 1;
}
// One world-wide rejection grid also resolves conflicts across tile seams.
export function populate(
  h: Heightfield,
  seed = 7543,
  attempts = 620,
  water?: Water,
  decisions?: Uint8Array,
): Grove {
  const offsets = new Uint32Array(1025),
    r = random(seed);
  const accepted: number[] = [];
  const grid = new Int32Array(1024 * 1024).fill(-1),
    rows: number[] = [];
  for (let t = 0; t < 1024; t++) {
    const X = ((t % 32) - 16) * 128,
      Z = ((t >> 5) - 16) * 128;
    offsets[t] = rows.length / stride;
    for (let i = 0; i < attempts; i++) {
      const x = Math.fround(X + r() * 128),
        z = Math.fround(Z + r() * 128),
        y = h.at(x, z);
      let k = treeType(h, x, z, r());
      const gx = Math.floor(x / 4 + 512),
        gz = Math.floor(z / 4 + 512),
        cell = gx + gz * 1024;
      let canopy = false;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const j = grid[cell + a + b * 1024];
          if (j >= 0) {
            const d = (x - rows[j]) ** 2 + (z - rows[j + 2]) ** 2;
            if (d < 32) canopy = true;
            if (d < 12.25 || (!a && !b)) k = -1;
          }
        }
      if (k >= 0) grid[cell] = rows.length;
      else {
        if (
          r() > 0.53 ||
          h.flow(x, z) > 0.41 ||
          h.slope(x, z) > 0.74 ||
          y > 710 ||
          (Math.abs(x) < 3 && Math.abs(z - spawn) < 72)
        )
          continue;
        const pick = r();
        k =
          pick < 0.055
            ? 11
            : y > 555
              ? 5
              : canopy
                ? pick < 0.12 && h.slope(x, z) < 0.18
                  ? 10
                  : pick < 0.38
                    ? 9
                    : pick < 0.58
                      ? 7
                      : 6
                : pick < 0.53
                  ? 8
                  : 5;
      }
      if (decisions) {
        const index = t * attempts + i;
        decisions[index] = k + 1;
        accepted.push(index);
      }
      const size = k === 11 ? 0.24 + 2.4 * r() ** 4 : 0.72 + 0.59 * r();
      rows.push(
        x,
        y,
        z,
        size,
        k === 10 ? 0 : r() * Math.PI * 2,
        k,
        Math.floor(r() * 3),
        0.76 + r() * 0.42,
        0.65 + 0.35 * r(),
        (r() - 0.5) * 0.13,
      );
    }
  }
  offsets[1024] = rows.length / stride;
  // Compact each tile after sampling so exclusion never advances the RNG.
  if (water) {
    let count = 0;
    for (let t = 0; t < 1024; t++) {
      const start = offsets[t];
      offsets[t] = count;
      for (let j = start; j < offsets[t + 1]; j++) {
        const i = j * stride;
        if (
          water.bankDistance(rows[i], rows[i + 2]) < 4 ||
          h.excluded(rows[i], rows[i + 2])
        ) {
          if (decisions) decisions[accepted[j]] |= 16;
          continue;
        }
        for (let k = 0; k < stride; k++) rows[count * stride + k] = rows[i + k];
        count++;
      }
    }
    offsets[1024] = count;
    rows.length = count * stride;
  }
  return { plants: new Float32Array(rows), offsets };
}
export function lod(d: number, previous: number, radii: number[], margin = 2) {
  let n = previous;
  while (n < radii.length && d > radii[n] + margin) n++;
  while (n > 0 && d < radii[n - 1] - margin) n--;
  return n;
}

// Replay only accepted placement choices. A rejected trial consumed four
// random draws. Trees used three before sizing, ground cover used five.
// Bit 4 denotes a later bank/building exclusion that still consumed draws.
export function replay(
  h: Heightfield,
  decisions: Uint8Array,
  seed = 7543,
  attempts = 620,
): Grove | undefined {
  if (decisions.length !== attempts * 1024) return;
  let count = 0;
  for (const code of decisions) {
    if ((code & 15) > 12 || code > 28 || code === 16) return;
    if (code && code < 16) count++;
  }
  const plants = new Float32Array(count * stride),
    offsets = new Uint32Array(1025),
    r = random(seed);
  let j = 0;
  for (let t = 0; t < 1024; t++) {
    offsets[t] = j / stride;
    const X = ((t % 32) - 16) * 128,
      Z = ((t >> 5) - 16) * 128;
    for (let i = 0; i < attempts; i++) {
      const code = decisions[t * attempts + i],
        k = (code & 15) - 1;
      if (!code) {
        r();
        r();
        r();
        r();
        continue;
      }
      const x = Math.fround(X + r() * 128),
        z = Math.fround(Z + r() * 128);
      r();
      if (k >= 5) {
        r();
        r();
      }
      if (code & 16) {
        for (let n = 0; n < (k === 10 ? 5 : 6); n++) r();
        continue;
      }
      plants[j++] = x;
      plants[j++] = h.at(x, z);
      plants[j++] = z;
      plants[j++] = k === 11 ? 0.24 + 2.4 * r() ** 4 : 0.72 + 0.59 * r();
      plants[j++] = k === 10 ? 0 : r() * Math.PI * 2;
      plants[j++] = k;
      plants[j++] = Math.floor(r() * 3);
      plants[j++] = 0.76 + r() * 0.42;
      plants[j++] = 0.65 + 0.35 * r();
      plants[j++] = (r() - 0.5) * 0.13;
    }
  }
  offsets[1024] = count;
  return { plants, offsets };
}
