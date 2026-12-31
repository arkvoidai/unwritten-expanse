import { splitSkins } from "./split.mjs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import {
  dedup,
  prune,
  meshopt,
  listTextureSlots,
  getBounds,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import validator from "gltf-validator";
import sharp from "sharp";
import draco from "draco3dgltf";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  copyFileSync,
  chmodSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
const [, , input, dir = "public/assets/characters"] = process.argv;
if (!input || !input.endsWith(".glb")) throw Error("Supply an embedded GLB");
const bytes = readFileSync(input);
if (bytes.length > 96 * 1024 * 1024) throw Error("96 MiB input limit");
const result = await validator.validateBytes(bytes, { maxIssues: 100 });
if (result.issues.numErrors)
  throw Error(JSON.stringify(result.issues.messages.slice(0, 5)));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.encoder": MeshoptEncoder,
    "meshopt.decoder": MeshoptDecoder,
    "draco3d.decoder": await draco.createDecoderModule(),
  });
const doc = await io.readBinary(bytes),
  root = doc.getRoot(),
  scene = root.listScenes()[0];
if (!scene) throw Error("No scene");
const bounds = getBounds(scene),
  height = bounds.max[1] - bounds.min[1];
if (!Number.isFinite(height) || height <= 0) throw Error("No visible geometry");
const unit = 1.75 / height,
  yaw = (Number(process.env.YAW_DEGREES || 0) * Math.PI) / 360;
if (!Number.isFinite(yaw)) throw Error("Invalid correction");
const frame = doc
  .createNode("Metres")
  .setScale([unit, unit, unit])
  .setRotation([0, Math.sin(yaw), 0, Math.cos(yaw)])
  .setTranslation([0, -bounds.min[1] * unit, 0]);
for (const child of scene.listChildren()) frame.addChild(child);
scene.addChild(frame);
for (const a of root.listAnimations())
  for (const c of a.listChannels()) {
    const node = c.getTargetNode();
    if (
      c.getTargetPath() !== "translation" ||
      !/(hips|pelvis|root)$/i.test(node?.getName() || "")
    )
      continue;
    const s = c.getSampler().clone(),
      o = s.getOutput().clone(),
      arr = o.getArray().slice();
    for (let i = 0; i < arr.length; i += 3) {
      const tangent = s.getInterpolation() === "CUBICSPLINE" && i % 9 !== 3;
      arr[i] = tangent ? 0 : node.getTranslation()[0];
      arr[i + 2] = tangent ? 0 : node.getTranslation()[2];
    }
    s.setOutput(o.setArray(arr));
    a.addSampler(s);
    c.setSampler(s);
  }
splitSkins(doc);
await doc.transform(
  prune({ keepLeaves: true, keepSolidTextures: true, keepAttributes: true }),
  dedup(),
);
const temp = mkdtempSync(join(tmpdir(), "hemp-"));
try {
  const basis = join(temp, "basisu"),
    encoder = "node_modules/basis_universal/bin/basisu";
  const available =
    process.platform === "linux" &&
    process.arch === "x64" &&
    existsSync(encoder);
  if (available) {
    copyFileSync(encoder, basis);
    chmodSync(basis, 0o700);
  }
  const queue = [];
  for (const tex of root.listTextures()) {
    if (tex.getMimeType() === "image/ktx2")
      throw Error("Use the PNG/JPEG source to build a compatible fallback");
    const slots = listTextureSlots(tex),
      normal = slots.some((s) => /normal/i.test(s)),
      linear = normal || slots.some((s) => /occlusion|metallic/i.test(s));
    const png = await sharp(tex.getImage(), { limitInputPixels: 67108864 })
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    tex.setImage(png).setMimeType("image/png");
    if (available) {
      const meta = await sharp(png).metadata();
      const align = (x) => Math.ceil(x / 4) * 4;
      await sharp(png)
        .resize(align(meta.width), align(meta.height), { fit: "fill" })
        .toFile(join(temp, "map.png"));
      execFileSync(
        basis,
        [
          "-ktx2",
          "-mipmap",
          ...(linear ? ["-linear"] : []),
          ...(normal ? ["-uastc", "-normal_map"] : ["-q", "155"]),
          "-file",
          "map.png",
          "-output_file",
          "map.ktx2",
        ],
        { cwd: temp, stdio: "pipe" },
      );
      queue.push([tex, readFileSync(join(temp, "map.ktx2"))]);
    }
  }
  const fallback = await io.writeBinary(doc);
  if (queue.length) {
    doc.createExtension(KHRTextureBasisu).setRequired(true);
    for (const [t, b] of queue) t.setImage(b).setMimeType("image/ktx2");
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const packed = await io.writeBinary(doc);
  await io.readBinary(packed);
  mkdirSync(dir, { recursive: true });
  for (const f of ["hero.glb", "hero.compat.glb"])
    if (resolve(input) === resolve(dir, f))
      throw Error("Store original outside output folder");
  writeFileSync(join(dir, "hero.glb"), packed);
  writeFileSync(join(dir, "hero.compat.glb"), fallback);
  console.log({
    original: bytes.length,
    compressed: packed.length,
    compat: fallback.length,
    ktx2: queue.length,
  });
} finally {
  rmSync(temp, { recursive: true, force: true });
}
