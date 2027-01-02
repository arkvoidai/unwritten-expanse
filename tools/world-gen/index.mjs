import {extend} from "./reach.mjs"
import { channel, carve, hydroMap } from "./channel.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { generate, derive } from "./generate.mjs";
const p = JSON.parse(readFileSync("tools/world-gen/plan.json"));
const n = 2048,
  start = performance.now();
let last = start;
function log(stage) {
  const t = performance.now();
  console.log(stage, Math.round(t - last), "ms");
  last = t;
}
const original = generate(n, p, log);
const { q } = original;
const stations = channel(q, n, original.flow, original.rivers);
carve(q, n, stations);
const path = "public/world/";
mkdirSync(path, { recursive: true });
const save = (file, data) => writeFileSync(path + file, data);
const reach=extend(p,stations,save,q,original.maps[3]);log("outer regions");
const { names, maps, rivers, flow } = derive(q, n);
const hydro = hydroMap(q, n, stations);
log("derive");
const delta = new Uint8Array(q.length * 2);
for (let i = 0; i < q.length; i++) {
  const d = q[i] - (i % n ? q[i - 1] : 0);
  delta[i] = d;
  delta[i + q.length] = d >> 8;
}
// Predict row deltas from the previous row. Separate the high bytes
// so gzip can compress long runs of sign extension.
const folds = delta.slice(),
  drainage = new Uint8Array(flow.byteLength);
for (let i = 0; i < flow.length; i++) {
  for (let j = 0; j < 4; j++)
    drainage[i + j * flow.length] = flow[i] >>> (8 * j);
  if (i < n) continue;
  const d =
    delta[i] +
    256 * delta[i + flow.length] -
    (delta[i - n] + 256 * delta[i - n + flow.length]);
  folds[i] = d;
  folds[i + flow.length] = d >> 8;
}
for (const [file, data] of [
  ["height", delta],
  ["folds", folds],
  ["drainage", drainage],
  ["channel", JSON.stringify(stations)],
  ["water", hydro],
  ["masks", Buffer.concat(maps)],
  ["rivers", JSON.stringify(rivers)],
]) {
  const packed = gzipSync(data, { level: 6 });
  save(file + ".bin", packed);
  console.log(file, packed.length);
}

save(
  "manifest.json",
  JSON.stringify({
    n,
    spacing: 2,
    reach,
    scale: 64,
    seed: p.seed,
    names,
    lines: rivers.length,
    min: q.reduce((a, b) => Math.min(a, b)) / 64,
    max: q.reduce((a, b) => Math.max(a, b)) / 64,
  }),
);
log("pack");
console.log("total ms", Math.round(performance.now() - start));
