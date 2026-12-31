import {
  rmSync,
  existsSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  copyFileSync,
  chmodSync,
  statSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { ids } from "../../src/game/materials/registry.ts";
import { bake, normal } from "./field.mjs";
import { foliage } from "./foliage.mjs";
const start = performance.now(),
  dir = "public/world/",
  tmp = "node_modules/.cache/reach/";
mkdirSync(dir, { recursive: true });
mkdirSync(tmp, { recursive: true });
const encoder = "node_modules/basis_universal/bin/basisu",
  basis = tmp + "basisu";
const ktx =
  process.platform === "linux" && process.arch === "x64" && existsSync(encoder);
if (ktx) {
  copyFileSync(encoder, basis);
  chmodSync(basis, 0o700);
}
const files = {},
  sources = {};
for (const id of ids) {
  const old = { limestone: "rock", soil: "dirt" }[id] ?? id;
  for (const kind of ["albedo", "normal", "orm", "height"]) {
    const stems = [
      "materials/" + id + "/" + kind,
      "terrain/" + old + "_" + kind,
    ];
    if (kind === "albedo")
      stems.push(
        "terrain/" + old,
        id === "limestone" ? "rocks/limestone" : "vegetation/" + id,
      );
    const file = stems
      .flatMap((x) =>
        ["png", "webp", "jpg", "jpeg"].map(
          (ext) => "public/assets/" + x + "." + ext,
        ),
      )
      .find((x) => existsSync(x));
    if (file) sources[id + "." + kind] = file;
  }
}
const hash = createHash("sha256");
for (const f of [
  "tools/texture-gen/index.mjs",
  "tools/texture-gen/field.mjs",
  "tools/texture-gen/foliage.mjs",
  "src/game/materials/registry.ts",
  ...Object.values(sources),
])
  hash.update(f).update(readFileSync(f));
const key = hash.update(String(ktx)).digest("hex");
const manifest = dir + "surfaces.json";
if (existsSync(manifest)) {
  const old = JSON.parse(readFileSync(manifest));
  if (
    old.key === key &&
    Object.keys(old.files).every((f) => existsSync(dir + f))
  ) {
    console.log("Cached materials", key);
    process.exit(0);
  }
}
for (const size of [1024, 2048]) {
  const n = size / 4,
    pad = 3,
    w = n - pad * 2,
    raw = { width: size, height: size, channels: 3 };
  const maps = {
    colour: Buffer.alloc(size * size * 3),
    relief: Buffer.alloc(size * size * 3),
    orm: Buffer.alloc(size * size * 3),
  };
  for (const [i, id] of ids.entries()) {
    const data = bake(i, w);
    const overrides = {};
    for (const k of ["albedo", "normal", "orm", "height"]) {
      const file = sources[id + "." + k];
      if (file)
        overrides[k] = await sharp(file)
          .resize(w, w, { fit: "fill" })
          .removeAlpha()
          .toColourspace("srgb")
          .raw()
          .toBuffer();
    }
    const height = (x, y) => {
      const j = ((x + w) % w) + ((y + w) % w) * w;
      return (overrides.height?.[j * 3] ?? data[j * 7 + 3]) / 255;
    };
    for (let j = 0; j < n; j++)
      for (let k = 0; k < n; k++) {
        const x = (k - pad + w) % w,
          y = (j - pad + w) % w,
          t = x + y * w;
        const off = 3 * ((i % 4) * n + k + size * ((i >> 2) * n + j));
        const [nx, ny] = normal(
          height(x - 1, y),
          height(x + 1, y),
          height(x, y - 1),
          height(x, y + 1),
          w * 0.012,
        );
        for (let c = 0; c < 3; c++) {
          maps.colour[off + c] =
            overrides.albedo?.[t * 3 + c] ?? data[7 * t + c];
          maps.orm[off + c] = overrides.orm?.[t * 3 + c] ?? data[7 * t + 4 + c];
        }
        maps.relief[off] =
          overrides.normal?.[t * 3] ?? Math.round(127.5 * (1 + nx));
        maps.relief[off + 1] =
          overrides.normal?.[t * 3 + 1] ?? Math.round(127.5 * (1 + ny));
        maps.relief[off + 2] = Math.round(255 * height(x, y));
      }
  }
  for (const [kind, pixels] of Object.entries(maps)) {
    const name = kind + size + ".webp";
    await sharp(pixels, { raw })
      .webp({ quality: kind === "relief" ? 91 : 84, effort: 3 })
      .toFile(dir + name);
    files[name] = statSync(dir + name).size;
  }
  if (!ktx) rmSync(dir + "colour" + size + ".ktx2", { force: true });
  if (ktx) {
    const name = "colour" + size + ".ktx2";
    await sharp(maps.colour, { raw })
      .png()
      .toFile(tmp + "colour.png");
    execFileSync(basis, [
      "-ktx2",
      "-q",
      "160",
      "-mipmap",
      "-max_threads",
      "4",
      "-file",
      tmp + "colour.png",
      "-output_file",
      dir + name,
    ]);
    files[name] = statSync(dir + name).size;
  }
}
writeFileSync(dir + "fronds.png", foliage());
files["fronds.png"] = statSync(dir + "fronds.png").size;
writeFileSync(
  manifest,
  JSON.stringify({
    key,
    ids,
    sources,
    files,
    ktx,
    layout:
      "4x4 row-major, 3px wrap gutters. relief = normal XY, height. ORM = AO, roughness, metalness.",
  }),
);
console.log(files, Math.round(performance.now() - start), "ms");
