import {
  Scene,
  Mesh,
  VertexData,
  RawTexture,
  Texture,
  Color3,
  StandardMaterial,
} from "@babylonjs/core";
import { TerrainMaterial } from "@babylonjs/materials/terrain/terrainMaterial";
import { Heightfield, clamp, noise, random } from "../../sim/height";
const files = __ASSETS__;
function layer(scene: Scene, name: string, base: number[], scale: number) {
  const rng = random(scale);
  function map(kind: string) {
    const file = files.find(
      (f) =>
        f.includes("/" + name + "_" + kind + ".") ||
        (kind === "albedo" && f.includes("/" + name + ".")),
    );
    if (file) return new Texture(file, scene);
    const pixels = new Uint8ClampedArray(256 * 256 * 4);
    for (let i = 0; i < 65536; i++) {
      const x = i % 256,
        y = i >> 8;
      const n =
        0.62 +
        rng() * 0.65 +
        0.14 * noise(x / 5, y / 5) +
        0.15 * noise(x / 17, y / 17);
      pixels.set(
        kind === "normal"
          ? [90 + 76 * rng(), 90 + 76 * rng(), 245, 255]
          : [...base.map((c) => c * n), 255],
        4 * i,
      );
    }
    const tex = RawTexture.CreateRGBATexture(
      new Uint8Array(pixels.buffer),
      256,
      256,
      scene,
      true,
      false,
    );
    tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.anisotropicFilteringLevel = 4;
    return tex;
  }
  const a = map("albedo");
  a.uScale = a.vScale = scale;
  return [a, map("normal")];
}
// TerrainMaterial is diffuse-only. Fold the packed map’s ambient occlusion into the blend.
async function occlusion(name: string) {
  const src = files.find((f) => f.includes("/" + name + "_orm."));
  if (!src) return;
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, 128, 128);
  return ctx.getImageData(0, 0, 128, 128).data;
}
export async function terrain(
  scene: Scene,
  h: Heightfield,
  progress: (n: number) => void,
) {
  const orm = await Promise.all(
    ["grass", "dirt", "rock"].map((n) => occlusion(n).catch(() => undefined)),
  );
  const mask = new Uint8Array(513 ** 2 * 4);
  const mat = new TerrainMaterial("meadow", scene);
  mat.specularColor = Color3.Black();
  const chunks: Mesh[] = [];
  for (let j = 0; j < 16; j++) {
    for (let i = 0; i < 16; i++) {
      const p = [],
        indices = [],
        normals = [],
        uv = [],
        colors = [],
        attrs = [];
      for (let b = 0; b <= 32; b++)
        for (let a = 0; a <= 32; a++) {
          const u = i * 32 + a,
            v = j * 32 + b,
            x = 2 * u - 512,
            z = 2 * v - 512,
            y = h.at(x, z),
            n = h.normal(x, z);
          const wet = noise(x / 13, z / 13),
            slope = 1 - n[1],
            grit = noise(x / 3, z / 3);
          const rock = clamp(
            (slope - 0.16 + grit * 0.075) * 6 + (y - 210) * 0.007,
          );
          const dirt = clamp((-0.08 - wet) * 1.3 + grit * 0.42 + slope * 1.6);
          mask.set([255, 255 * dirt, 255 * rock, 255], 4 * (u + v * 513));
          const ao = orm.map((d) =>
            d ? d[((v % 128) * 128 + (u % 128)) * 4] / 255 : 1,
          );
          const visibility =
            (ao[0] * (1 - dirt) + ao[1] * dirt) * (1 - rock) + ao[2] * rock;
          const shade =
            visibility *
            (0.89 + 0.14 * wet + 0.08 * grit + 0.1 * noise(x / 50, z / 50));
          colors.push(shade, shade, shade + rock * 0.06, 1);
          p.push(x, y, z);
          normals.push(...n);
          uv.push((u + 0.5) / 513, (v + 0.5) / 513);
          attrs.push(slope, y, wet);
          const k = b * 33 + a;
          if (a * b) indices.push(k - 34, k - 33, k, k - 34, k, k - 1);
        }
      const mesh = new Mesh("ridge", scene),
        d = new VertexData();
      d.positions = p;
      d.indices = indices;
      d.normals = normals;
      d.uvs = uv;
      d.colors = colors;
      d.applyToMesh(mesh);
      mesh.setVerticesData("climate", attrs, false, 3);
      mesh.material = mat;
      mesh.receiveShadows = true;
      mesh.freezeWorldMatrix();
      chunks.push(mesh);
    }
    progress(20 + j * 3);
    if (j % 3 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  try {
    mat.mixTexture = RawTexture.CreateRGBATexture(
      mask,
      513,
      513,
      scene,
      false,
      false,
    );
    [mat.diffuseTexture1, mat.bumpTexture1] = layer(
      scene,
      "grass",
      [130, 144, 80],
      675,
    );
    [mat.diffuseTexture2, mat.bumpTexture2] = layer(
      scene,
      "dirt",
      [156, 134, 102],
      521,
    );
    [mat.diffuseTexture3, mat.bumpTexture3] = layer(
      scene,
      "rock",
      [161, 159, 151],
      314,
    );
  } catch {
    const basic = new StandardMaterial("vertex fallback", scene);
    basic.diffuseColor = new Color3(0.48, 0.52, 0.32);
    for (const mesh of chunks) mesh.material = basic;
    scene.metadata.textureFallback = true;
  }
}
