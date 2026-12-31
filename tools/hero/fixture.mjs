import { Document, NodeIO } from "@gltf-transform/core";
import { PNG } from "pngjs";
export async function fixture(path) {
  const d = new Document(),
    b = d.createBuffer();
  const acc = (type, data) =>
    d.createAccessor().setBuffer(b).setType(type).setArray(data);
  const hip = d.createNode("mixamorig:Hips"),
    spine = d.createNode("Spine").setTranslation([0, 1, 0]);
  hip.addChild(spine);
  const skin = d
    .createSkin()
    .addJoint(hip)
    .addJoint(spine)
    .setInverseBindMatrices(
      acc(
        "MAT4",
        new Float32Array([
          1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0,
          0, 0, 0, 1, 0, 0, -1, 0, 1,
        ]),
      ),
    );
  const pos = [],
    weights = [],
    joints = [],
    indices = [],
    uv = [];
  for (let i = 0; i <= 40; i++)
    for (let j = 0; j <= 16; j++) {
      const n = i * 17 + j;
      pos.push(j / 24 - 0.33, i / 20, 0);
      uv.push(j / 16, i / 40);
      joints.push(0, 1, 0, 0);
      weights.push(1 - i / 40, i / 40, 0, 0);
      if (i * j) indices.push(n - 18, n - 17, n, n - 18, n, n - 1);
    }
  const img = new PNG({ width: 16, height: 16 });
  img.data.fill(230);
  const tex = d
    .createTexture()
    .setImage(PNG.sync.write(img))
    .setMimeType("image/png");
  const prim = d
    .createPrimitive()
    .setMaterial(
      d.createMaterial().setDoubleSided(true).setBaseColorTexture(tex),
    )
    .setIndices(acc("SCALAR", new Uint16Array(indices)));
  for (const [name, type, arr] of [
    ["POSITION", "VEC3", pos],
    ["WEIGHTS_0", "VEC4", weights],
    ["JOINTS_0", "VEC4", joints],
    ["TEXCOORD_0", "VEC2", uv],
  ])
    prim.setAttribute(
      name,
      acc(
        type,
        name === "JOINTS_0" ? new Uint8Array(arr) : new Float32Array(arr),
      ),
    );
  d.createScene()
    .addChild(hip)
    .addChild(
      d
        .createNode("fixture")
        .setMesh(d.createMesh().addPrimitive(prim))
        .setSkin(skin),
    );
  for (const name of ["Rest Idle", "mixamo|Jog"]) {
    const s = d
      .createAnimationSampler()
      .setInput(acc("SCALAR", new Float32Array([0, 1])))
      .setOutput(
        acc("VEC4", new Float32Array([0, 0, 0, 1, 0, 0, 0.1, Math.sqrt(0.99)])),
      );
    d.createAnimation(name)
      .addSampler(s)
      .addChannel(
        d
          .createAnimationChannel()
          .setSampler(s)
          .setTargetNode(spine)
          .setTargetPath("rotation"),
      );
  }
  await new NodeIO().write(path, d);
}
