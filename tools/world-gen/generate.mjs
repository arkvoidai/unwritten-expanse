import { height, noise, clamp, random, spawn } from "../../src/sim/relief.ts";
const smooth = (t) => t * t * (3 - 2 * t);
export function relief(x, z, p) {
  const phase = (p.seed - 932) * 0.013;
  const u =
    x -
    p.valleyX +
    p.valleyBend * Math.sin(z / 397) +
    117 * noise(x / 355 + phase, z / 411);
  const v = z + 100 * noise(z / 305, x / 408 + phase);
  const side = Math.abs(u + p.ridgeTilt * v);
  let ridge = 0,
    w = 1;
  for (let f = 1 / 590; f < 0.35; f *= 2.08) {
    const a = 1 - Math.abs(noise((u + v * 0.29) * f + phase + 24, v * f));
    ridge += w * a * a;
    w *= 0.49 * (0.65 + 0.35 * a);
  }
  const shoulder = smooth(clamp((side - 45) / 700));
  const spine = Math.exp(-(((side - p.ridgeX) / 432) ** 2));
  const lake = smooth(
    clamp(
      (Math.hypot(x - p.lakeX, z - p.lakeZ) - p.lakeRadius * 0.55) /
        p.lakeRadius,
    ),
  );
  const outer =
    18 +
    lake *
      (42 +
        55 * noise(u / 340, v / 373) +
        85 * ridge +
        shoulder * (140 + 155 * ridge) +
        spine * (155 + 122 * ridge));
  const blend = smooth(clamp((Math.max(Math.abs(x), Math.abs(z)) - 410) / 290));
  return blend < 1 ? height(x, z) * (1 - blend) + blend * outer : outer;
}
export function erode(h, n, p) {
  const r = random(p.seed),
    offs = [-1, 1, n, -n, -n - 1, -n + 1, n - 1, n + 1];
  // Carry sediment over a bilinear surface with inertia and finite water.
  for (let drop = 0; drop < p.droplets; drop++) {
    let x = 2 + r() * (n - 5),
      z = 2 + r() * (n - 5),
      dx = 0,
      dz = 0,
      load = 0,
      water = 1,
      last = 0;
    for (let j = 0; j < 56; j++) {
      const a = x | 0,
        b = z | 0,
        k = a + n * b,
        u = x - a,
        v = z - b;
      last = k;
      const gx = (h[k + 1] - h[k]) * (1 - v) + (h[k + n + 1] - h[k + n]) * v;
      const gz = (h[k + n] - h[k]) * (1 - u) + (h[k + n + 1] - h[k + 1]) * u;
      dx = 0.42 * dx - 0.58 * gx;
      dz = 0.42 * dz - 0.58 * gz;
      const len = Math.sqrt(dx * dx + dz * dz);
      if (len < 0.0001) break;
      dx /= len;
      dz /= len;
      const fall = -dx * gx - dz * gz;
      const change = clamp(
        (Math.max(0, fall) * water * 0.8 - load) * 0.32,
        -load,
        0.38,
      );
      load += change;
      h[k] -= change * (1 - u) * (1 - v);
      h[k + 1] -= change * u * (1 - v);
      h[k + n] -= change * (1 - u) * v;
      h[k + n + 1] -= change * u * v;
      water *= 0.954;
      x += dx;
      z += dz;
      if (x < 1 || z < 1 || x >= n - 2 || z >= n - 2 || fall < -0.1) break;
    }
    h[last] += load;
  }
  for (let j = 0; j < 4; j++)
    for (let i = n + 1; i < h.length - n - 1; i++) {
      if (i % n === 0 || i % n === n - 1) continue;
      let to = i;
      for (const d of offs) if (h[i + d] < h[to]) to = i + d;
      const move = Math.max(0, h[i] - h[to] - 2.1) * 0.21;
      h[i] -= move;
      h[to] += move;
    }
}
export function derive(q, n) {
  const size = n * n,
    down = new Int32Array(size).fill(-1),
    flow = new Uint32Array(size).fill(1),
    incoming = new Uint8Array(size),
    queue = new Uint32Array(size);
  const dirs = [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1];
  for (let z = 1; z < n - 1; z++)
    for (let x = 1; x < n - 1; x++) {
      const k = x + z * n;
      let best = 0;
      for (let j = 0; j < 8; j++) {
        const drop = (q[k] - q[k + dirs[j]]) * (j < 4 ? 1 : 0.7071);
        if (drop > best) {
          down[k] = k + dirs[j];
          best = drop;
        }
      }
      if (best) incoming[down[k]]++;
    }
  let end = 0;
  for (let i = 0; i < size; i++) if (!incoming[i]) queue[end++] = i;
  for (let i = 0; i < end; i++) {
    const k = queue[i],
      d = down[k];
    if (d >= 0) {
      flow[d] += flow[k];
      if (!--incoming[d]) queue[end++] = d;
    }
  }
  const names = [
    "slope",
    "curvature",
    "flow",
    "moisture",
    "snow",
    "rock",
    "forest",
  ];
  const maps = names.map(() => new Uint8Array(size));
  const rivers = [],
    visited = new Uint8Array(size);
  const byte = (x) => Math.round(clamp(x) * 31) * 8;
  for (let k = 0; k < size; k++) {
    const x = ((k % n) - n / 2) * 2,
      z = (Math.floor(k / n) - n / 2) * 2;
    const a = x === -n ? k : k - 1,
      b = x === n - 2 ? k : k + 1,
      c = z === -n ? k : k - n,
      d = z === n - 2 ? k : k + n;
    const s =
      (Math.atan(Math.hypot(q[a] - q[b], q[c] - q[d]) / 256) * 2) / Math.PI;
    const curve = (q[a] + q[b] + q[c] + q[d] - 4 * q[k]) / 256;
    const f = Math.log2(flow[k]) / 20,
      y = q[k] / 64;
    const wet =
      0.35 + f * 1.65 - s * 0.43 + curve * 0.2 + 0.17 * noise(x / 72, z / 76);
    maps[0][k] = byte(s);
    maps[1][k] = byte(0.5 + curve);
    maps[2][k] = Math.round(255 * f);
    maps[3][k] = byte(wet);
    maps[4][k] = byte((y - 740) / 135 - s * 0.55);
    maps[5][k] = byte((s - 0.26) * 3 + (y - 450) / 380 - curve * 0.22);
    maps[6][k] = byte(
      (wet + 0.33) * clamp((0.65 - s) * 3) * clamp((570 - y) / 290),
    );
  }
  for (let j = 0; j < end; j++) {
    let k = queue[j];
    if (flow[k] < 400 || visited[k]) continue;
    const line = [];
    while (k >= 0) {
      line.push([((k % n) - n / 2) * 2, (Math.floor(k / n) - n / 2) * 2]);
      if (visited[k]) break;
      visited[k] = 1;
      k = down[k];
    }
    if (line.length >= 6) rivers.push(line);
  }
  return { names, maps, rivers, flow, down };
}
export function generate(n, p, log = () => {}) {
  const h = Float32Array.from({ length: n * n }, (_, i) =>
    relief(((i % n) - n / 2) * 2, (Math.floor(i / n) - n / 2) * 2, p),
  );
  log("base");
  erode(h, n, p);
  log("erosion");
  const q = Uint16Array.from(h, (y, i) => {
    const x = ((i % n) - n / 2) * 2,
      z = (Math.floor(i / n) - n / 2) * 2;
    if (Math.hypot(x, z - spawn) < 16) y = height(x, z);
    return Math.round(clamp(y, 0, 1023) * 64);
  });
  return { q, ...derive(q, n) };
}
