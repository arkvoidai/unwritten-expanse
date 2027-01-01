import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { populate, replay } from "../../src/sim/ecology.ts";
import { decode, Heightfield } from "../../src/sim/height.ts";
import { Water } from "../../src/sim/water.ts";
const base = "public/world/";
const read = (name) =>
  new Uint8Array(gunzipSync(readFileSync(base + name + ".bin")));
const { n, reach } = JSON.parse(readFileSync(base + "manifest.json"));
const field = decode(read("height"), read("masks"), n);
const h = new Heightfield(field.data, field.maps);
h.cells = reach.cells;
h.outer = new Uint16Array(read("reach").buffer);
const water = new Water(
  JSON.parse(new TextDecoder().decode(read("channel"))),
  (x, z) => h.at(x, z),
);
const decisions = new Uint8Array(1024 * 620);
const original = populate(h, 7543, 620, water, decisions);
const restored = replay(h, decisions);
for (const key of ["plants", "offsets"])
  assert(
    Buffer.from(original[key].buffer).equals(Buffer.from(restored[key].buffer)),
    "Placement replay mismatch: " + key,
  );
const packed = gzipSync(decisions);
writeFileSync(base + "grove.bin", packed);
console.log(
  original.plants.length / 10,
  "identical plants,",
  packed.length,
  "bytes",
);
