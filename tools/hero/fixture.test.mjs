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
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 20000);
