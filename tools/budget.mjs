import { readFileSync, readdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
const files = readdirSync("dist", { recursive: true })
  .map((f) => "dist/" + f)
  .filter((f) => statSync(f).isFile());
const sum = (xs, measure) =>
  xs.reduce((total, path) => total + measure(path), 0);
const js = sum(
  files.filter((p) => p.endsWith(".js")),
  (p) => gzipSync(readFileSync(p)).byteLength,
);
const assets = sum(
  files.filter((p) => !/\.(js|css|html)$/.test(p)),
  (p) => statSync(p).size,
);
console.log({ gzipJS: js, staticAssets: assets });
assert(js <= 1600000, "Combined gzip JS exceeds 1,600,000 B");
assert(assets <= 32000000, "Static assets exceed 32,000,000 B");
