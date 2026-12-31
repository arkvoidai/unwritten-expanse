import { sample } from "../texture-gen/field.mjs";
import { mesh, density } from "./nets.mjs";
import { gunzipSync, gzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { proxies } from "./proxies.mjs";
const started = performance.now();
const marks = JSON.parse(readFileSync("world/landmarks.json"));
// Sink the entire foundation below the lowest point of the footprint.
const field = gunzipSync(readFileSync("public/world/height.bin")),
  heights = new Uint16Array(2048 * 2048);
for (let i = 0; i < heights.length; i++)
  heights[i] =
    (i % 2048 ? heights[i - 1] : 0) +
    field[i] +
    256 * field[i + heights.length];
function foot(m) {
  const at = (x, z) =>
    heights[Math.round(x / 2) + 1024 + (Math.round(z / 2) + 1024) * 2048] / 64;
  let bottom = at(m.x, m.z);
  const w = m.radius * (m.arch ? 1.8 : 1.32);
  for (let x = -w; x <= w; x += 2)
    for (let z = -m.radius * 1.2; z <= m.radius * 1.2; z += 2)
      bottom = Math.min(bottom, at(m.x + x, m.z + z));
  return Math.min(4.9, ((at(m.x, m.z) - bottom + 10) * 4.55) / m.height);
}
const bytes = [],
  info = [];
const atlas = new PNG({
  width: 96 * 12,
  height: 192 * 3 * Math.ceil(marks.length / 4),
});
// CPU z-buffer. Unfold the upper octahedron to a square, centre at zenith.
function raster({ vertices: v, indices: f }, rock) {
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const yaw = Math.atan2(i, j),
        s = Math.sin(yaw),
        c = Math.cos(yaw),
        top = !i && !j;
      const ox = ((rock % 4) * 3 + i + 1) * 96,
        oy = (Math.floor(rock / 4) * 3 + j + 1) * 192;
      const depth = new Float32Array(96 * 192).fill(-Infinity);
      const p = [];
      for (let k = 0; k < v.length; k += 7) {
        const x = v[k],
          y = v[k + 1],
          z = v[k + 2];
        p.push([
          48 + (x * c - z * s) * 21,
          96 + (top ? -z : y) * 17,
          top ? y : x * s + z * c,
          k,
        ]);
      }
      for (let k = 0; k < f.length; k += 3) {
        const a = p[f[k]],
          b = p[f[k + 1]],
          d = p[f[k + 2]];
        const u = b[0] - a[0],
          w = b[1] - a[1],
          l = d[0] - a[0],
          m = d[1] - a[1],
          det = u * m - w * l;
        if (Math.abs(det) < 1e-7) continue;
        for (
          let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], d[1])));
          y <= Math.min(191, Math.max(a[1], b[1], d[1]));
          y++
        )
          for (
            let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], d[0])));
            x <= Math.min(95, Math.max(a[0], b[0], d[0]));
            x++
          ) {
            const t = ((x - a[0]) * m - (y - a[1]) * l) / det,
              h = ((y - a[1]) * u - (x - a[0]) * w) / det,
              r = 1 - t - h;
            if (Math.min(r, t, h) < -1e-5) continue;
            const z = r * a[2] + t * b[2] + h * d[2];
            if (z <= depth[x + y * 96]) continue;
            depth[x + y * 96] = z;
            const at = 4 * (ox + x + (oy + y) * atlas.width);
            for (let q = 3; q < 7; q++) {
              const val = v[a[3] + q] * r + v[b[3] + q] * t + v[d[3] + q] * h;
              atlas.data[at + q - 3] =
                q === 6 ? 222 + val * 33 : 128 + 127 * val;
            }
          }
      }
    }
}
for (let i = 0; i < marks.length + 24; i++) {
  const small = i >= marks.length,
    mark = marks[i] ?? { name: "talus" + (i - marks.length) };
  const fn = density(i + 932, mark.arch, small, mark.lean);
  const lod = [],
    item = { ...mark, lod };
  for (const n of small ? [12, 7, 5] : [56, 26, 11]) {
    const geometry = mesh(fn, n, small, mark.arch);
    const { vertices, indices } = geometry;
    if (!small) {
      const extra = Math.max(0, foot(mark) - 0.36);
      for (let k = 1; k < vertices.length; k += 7)
        vertices[k] -=
          extra * Math.min(1, Math.max(0, (0.4 - vertices[k]) / 0.85));
    }
    if (!lod.length) {
      // Offset shared LOD0 vertices before proxy extraction and quantization.
      const scale = small ? 3 : mark.radius / 3.2;
      for (let j = 0; j < vertices.length; j += 7) {
        const u =
          (Math.abs(vertices[j + 3]) > Math.abs(vertices[j + 5])
            ? vertices[j + 2]
            : vertices[j]) * scale;
        const v =
          vertices[j + 1] * (small ? scale : mark.height / (4.55 * 3.2));
        const d =
          (sample(2, u - Math.floor(u), v - Math.floor(v))[3] - 0.52) *
          (small ? 0.044 : 0.009);
        for (let axis = 0; axis < 3; axis++)
          vertices[j + axis] += vertices[j + axis + 3] * d;
      }
      item.boxes = proxies(vertices, indices, small);
      if (!small) raster(geometry, i);
    }
    lod.push([vertices.length / 7, indices.length]);
    const packed = Int16Array.from(vertices, (v, k) =>
      Math.round(v * (k % 7 < 3 ? 5800 : 32000)),
    );
    bytes.push(Buffer.from(packed.buffer), Buffer.from(indices.buffer));
  }
  info.push(item);
}
const header = Buffer.from(JSON.stringify(info));
const size = Buffer.alloc(4);
size.writeUInt32LE(header.length);
const data = gzipSync(
  Buffer.concat([size, header, Buffer.alloc(header.length % 2), ...bytes]),
);
const png = PNG.sync.write(atlas);
writeFileSync("public/world/karst.bin", data);
writeFileSync("public/world/views.png", png);
console.log(
  "karst",
  Math.round(performance.now() - started),
  "ms",
  data.length,
  "bytes, atlas",
  png.length,
);
console.log(info.slice(0, 12).map((i) => i.lod.map((l) => l[1] / 3)));
