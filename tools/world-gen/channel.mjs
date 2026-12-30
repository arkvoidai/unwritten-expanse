import { clamp, noise } from "../../src/sim/relief.ts";
const ease = (t) => t * t * (3 - 2 * t);
function interpolate(points, z) {
  for (let i = 1; i < points.length; i++) {
    const [a, x] = points[i - 1],
      [b, y] = points[i];
    if (z <= b) return x + (y - x) * clamp((z - a) / (b - a));
  }
  return points.at(-1)[1];
}
// Stations run upstream in +Z. Guides span sinks where D8 traces end.
const guide = [
  [-220, 118],
  [-196, 112],
  [-166, 57],
  [-146, 22],
  [-108, 4],
  [-32, -3],
  [34, -9],
  [80, -26],
  [126, -54],
  [154, -61],
  [190, -75],
  [234, -86],
];
const level = [
  [-220, 32],
  [-188, 32.3],
  [-164, 33.1],
  [-128, 34],
  [-98, 36.9],
  [-68, 39],
  [76, 39],
  [96, 40.5],
  [118, 45],
  [144, 45.15],
  [154, 113],
  [182, 114.2],
  [234, 128],
];
export function profile(distance, radius, depth) {
  const t = Math.abs(distance) / radius;
  return t <= 1 ? -depth * (1 - t * t) : Math.min(3, (t - 1) * depth * 2);
}
export function channel(q, n, flow, rivers) {
  const index = (x, z) =>
    Math.round(x / 2 + n / 2) + Math.round(z / 2 + n / 2) * n;
  const path = [],
    traces = new Set();
  for (const line of rivers) for (const [x, z] of line) traces.add(index(x, z));
  for (let z = -220; z <= 234; z += 2) {
    const base = interpolate(guide, z);
    let best = -Infinity,
      x = base;
    for (let u = Math.round(base / 2) * 2 - 20; u <= base + 20; u += 2) {
      const i = index(u, z);
      const rank =
        Math.log2(1 + flow[i]) * 1.25 +
        (traces.has(i) ? 3 : 0) -
        q[i] / 128 -
        Math.abs(u - base) * 0.29;
      if (rank > best) {
        best = rank;
        x = u;
      }
    }
    path.push({
      x,
      z,
      y: interpolate(level, z),
      flux: Math.log2(1 + flow[index(x, z)]),
    });
  }
  // Smooth the selected erosion pixels into connected centre-line samples.
  for (let pass = 0; pass < 12; pass++) {
    const old = path.map((p) => p.x);
    path.forEach((p, i) => {
      if (i && i < path.length - 1)
        p.x = (old[i - 1] + old[i] * 2 + old[i + 1]) / 4;
    });
  }
  for (const [i, p] of path.entries()) {
    const { x, y, z } = p,
      a = path[i - 1] ?? p,
      b = path[i + 1] ?? p;
    const slope = (b.y - a.y) / Math.max(2, Math.hypot(a.x - b.x, a.z - b.z));
    const lake = ease(clamp((74 - Math.abs(z - 4)) / 36));
    const pool = ease(clamp((26 - Math.abs(z - 130)) / 17));
    const end = ease(clamp(Math.min(z + 220, 234 - z) / 14));
    const width = interpolate(
      [
        [-220, 15],
        [-204, 24],
        [-156, 23],
        [-128, 12],
        [-64, 14],
        [102, 13],
        [144, 10],
        [154, 9],
        [234, 10],
      ],
      z,
    );
    p.r =
      width +
      lake * (39 + 6 * noise(x / 28, z / 19)) +
      pool * 15 +
      noise(x / 17, z / 13) * 2 +
      clamp((p.flux - 6) / 4) * 2 -
      3 * clamp(slope * 4);
    p.depth =
      (2.35 +
        0.22 * Math.sin(z / 12) +
        lake * 8 +
        pool * 5 -
        clamp(slope * 5) * 1.22) *
      (end * 1.2 - 0.2);
    p.speed = z >= -68 && z <= 76 ? 0 : Math.min(3.6, 0.45 + slope * 15);
    p.type =
      z > 144 && z < 154
        ? "fall"
        : z >= -68 && z <= 76
          ? "lake"
          : z >= 118 && z <= 144
            ? "pool"
            : "river";
  }
  return path;
}
export function carve(q, n, path) {
  for (const { x, z, r, y, depth } of path) {
    for (let u = Math.floor((x - r - 32) / 2) * 2; u < x + r + 32; u += 2) {
      const i = (u + n) / 2 + ((z + n) * n) / 2;
      const side = Math.abs(u - x),
        d = side - r;
      const reach = clamp(Math.min(z - path[0].z, path.at(-1).z - z) / 6);
      const blend = 1 - ease(clamp((d - 4) / 26));
      const bed =
        y + profile(side, r, Math.max(0.1, depth)) + Math.max(0, 0.1 - depth);
      const shelf = bed + 0.085 * noise(u / 2, z / 2) + Math.max(0, d) * 0.13;
      q[i] = Math.round(q[i] + (shelf * 64 - q[i]) * blend * ease(reach));
    }
  }
}
// RGBA8 on the 2 m lattice, aligned to [-256,254] on both axes.
export function hydroMap(q, n, path) {
  const bytes = new Uint8Array(256 * 256 * 4);
  for (let j = 0; j < path.length; j++) {
    const p = path[j],
      a = path[j - 1] ?? p,
      b = path[j + 1] ?? p;
    const dx = a.x - b.x,
      dz = a.z - b.z,
      length = Math.hypot(dx, dz);
    for (let x = -256; x < 256; x += 2) {
      const id = 4 * ((x + 256) / 2 + (p.z + 256) * 128);
      const d = Math.abs(x - p.x) - p.r;
      const h = p.y - q[(x + n) / 2 + ((p.z + n) * n) / 2] / 64;
      bytes[id] = Math.round(20 * clamp(h, 0, 12.75) * clamp((4 - d) / 3));
      bytes[id + 1] = Math.round(128 + (127 * dx) / length);
      bytes[id + 2] = Math.round(128 + (127 * dz) / length);
      bytes[id + 3] = Math.round(255 * clamp((5 - d) / 5));
    }
  }
  return bytes;
}
