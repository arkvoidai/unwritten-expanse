// Keep the original joint nodes and their animation channels. Compact the
// vertex stream and inverse bind palette together for each triangle batch.
export function splitSkins(doc, limit = 48) {
  for (const node of doc.getRoot().listNodes()) {
    const skin = node.getSkin(),
      mesh = node.getMesh();
    if (!skin || !mesh || skin.listJoints().length <= limit) continue;
    const joints = skin.listJoints();
    if (
      mesh
        .listPrimitives()
        .some((p) => p.getMode() !== 4 || p.listTargets().length)
    ) {
      console.warn(
        "Morph or non-triangle primitive retained for texture or CPU skinning",
      );
      continue;
    }
    const gather = (a, ids) => {
      const data = a.getArray(),
        n = a.getElementSize(),
        out = new data.constructor(ids.length * n);
      ids.forEach((id, i) =>
        out.set(data.subarray(id * n, (id + 1) * n), i * n),
      );
      return a.clone().setArray(out);
    };
    for (const p of mesh.listPrimitives()) {
      const attrs = p.listSemantics(),
        groups = attrs
          .filter((k) => k.startsWith("JOINTS_"))
          .map((k) => [
            p.getAttribute(k).getArray(),
            p.getAttribute(k.replace("JOINTS", "WEIGHTS")).getArray(),
          ]);
      const indices =
        p.getIndices()?.getArray() ??
        Array.from(
          { length: p.getAttribute("POSITION").getCount() },
          (_, i) => i,
        );
      const palette = new Map(),
        verts = new Map(),
        faces = [];
      function flush() {
        const ids = [...verts.keys()],
          part = doc.createPrimitive().setMaterial(p.getMaterial());
        for (const k of attrs) {
          const a = gather(p.getAttribute(k), ids);
          if (k.startsWith("JOINTS_")) {
            const data = a.getArray();
            for (let i = 0; i < data.length; i++)
              data[i] = palette.get(data[i]) ?? 0;
          }
          part.setAttribute(k, a);
        }
        part.setIndices(
          doc
            .createAccessor()
            .setType("SCALAR")
            .setBuffer(p.getAttribute("POSITION").getBuffer())
            .setArray(
              ids.length >= 65535
                ? new Uint32Array(faces)
                : new Uint16Array(faces),
            ),
        );
        const subset = doc.createSkin().setSkeleton(skin.getSkeleton());
        for (const j of palette.keys()) subset.addJoint(joints[j]);
        const ibm = skin.getInverseBindMatrices();
        if (ibm)
          subset.setInverseBindMatrices(gather(ibm, [...palette.keys()]));
        node.addChild(
          doc
            .createNode("skin-part")
            .setSkin(subset)
            .setMesh(doc.createMesh().addPrimitive(part)),
        );
        faces.length = 0;
        palette.clear();
        verts.clear();
      }
      for (let i = 0; i < indices.length; i += 3) {
        const used = new Set();
        for (let t = i; t < i + 3; t++)
          for (const [js, ws] of groups)
            for (let k = indices[t] * 4; k < indices[t] * 4 + 4; k++)
              if (ws[k]) used.add(js[k]);
        if (used.size > limit) throw Error("Triangle exceeds palette limit");
        if (
          palette.size + [...used].filter((j) => !palette.has(j)).length >
          limit
        )
          flush();
        for (const j of used) if (!palette.has(j)) palette.set(j, palette.size);
        for (let t = i; t < i + 3; t++) {
          const v = indices[t];
          if (!verts.has(v)) verts.set(v, verts.size);
          faces.push(verts.get(v));
        }
      }
      if (faces.length) flush();
    }
    node.setMesh(null).setSkin(null);
  }
}
