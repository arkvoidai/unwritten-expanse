import { it, expect } from "vitest";
import { fixture } from "./fixture.mjs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateManifest } from "../../src/game/assets/manifest";
it("requires a licence on every indexed file", () => {
  const e = {
    id: "a",
    path: "a.glb",
    size: 10,
    author: "Studio",
    type: "model",
    hash: "0".repeat(64),
    sourceURL: "https://example.org",
    attribution: "",
  };
  expect(() => validateManifest([e])).toThrow();
  expect(validateManifest([{ ...e, license: "Fixture" }])).toHaveLength(1);
});
it("round trips the skin and two tracks through meshopt", async () => {
  const dir = mkdtempSync(join(tmpdir(), "testhero-")),
    file = join(dir, "original.glb");
  try {
    await fixture(file);
    const b = readFileSync(file);
    execFileSync(process.execPath, ["tools/hero/optimize.mjs", file, dir]);
    const packed = readFileSync(join(dir, "hero.glb"));
    expect(packed.length).toBeLessThan(b.length);
    expect(b.equals(readFileSync(file))).toBe(true);
    const json = JSON.parse(
      packed.subarray(20, 20 + packed.readUInt32LE(12)).toString(),
    );
    expect(json.skins[0].joints).toHaveLength(2);
    expect(json.animations).toHaveLength(2);
    expect(json.extensionsUsed).toContain("EXT_meshopt_compression");
    if (process.platform === "linux" && process.arch === "x64")
      expect(json.extensionsUsed).toContain("KHR_texture_basisu");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 20000);
import { Document } from "@gltf-transform/core";
import { splitSkins } from "./split.mjs";
it("splits a 51-joint skin on triangle boundaries and remaps local indices", () => {
  const d = new Document(),
    skin = d.createSkin(),
    p = d.createPrimitive(),
    b = d.createBuffer();
  const root = d
    .createNode()
    .setSkin(skin)
    .setMesh(d.createMesh().addPrimitive(p));
  d.createScene().addChild(root);
  const data = [];
  for (let i = 0; i < 51; i++) {
    skin.addJoint(d.createNode(String(i)));
    data.push(i, 0, 0, 0);
  }
  for (const [k, t, a] of [
    ["POSITION", "VEC3", new Float32Array(153)],
    ["JOINTS_0", "VEC4", new Uint8Array(data)],
    ["WEIGHTS_0", "VEC4", Float32Array.from(data, (_, i) => +(i % 4 === 0))],
  ])
    p.setAttribute(k, d.createAccessor().setBuffer(b).setType(t).setArray(a));
  splitSkins(d);
  expect(
    root.listChildren().map((n) => n.getSkin().listJoints().length),
  ).toEqual([48, 3]);
  const last = root.listChildren()[1];
  expect(last.getSkin().listJoints()[0].getName()).toBe("48");
  expect([
    ...last.getMesh().listPrimitives()[0].getAttribute("JOINTS_0").getArray(),
  ]).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0]);
});
