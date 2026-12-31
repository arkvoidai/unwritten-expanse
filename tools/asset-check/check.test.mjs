import { it, expect } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check } from "./check.mjs";
import { AssetLedgerSchema } from "../../content-schema/AssetLedgerSchema.mjs";
const a = {
  id: "oak",
  path: "public/oak.glb",
  kind: "model",
  source: "licensed",
  author: "Test artist",
  licence: {
    name: "Fixture terms",
    url: "https://example.org/test",
    commercialUseAllowed: true,
    redistributionAllowed: true,
    attributionRequired: false,
    verifiedBy: "Test reviewer",
    verifiedOn: "2024-01-15",
  },
  usage: ["test"],
  notes: "fixture",
  budgetClass: "tree",
  maturityLevel: "L3",
};
function run(entries) {
  const root = mkdtempSync(join(tmpdir(), "gate-"));
  try {
    for (const dir of ["assets", "public", "content/art"])
      mkdirSync(join(root, dir), { recursive: true });
    for (const [name, data] of [
      ["assets/ledger.json", entries],
      ["content/art/runtime.json", ["oak"]],
      ["public/oak.glb", "fixture"],
    ])
      writeFileSync(join(root, name), JSON.stringify(data));
    return check(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
it("admits complete licensed records", () => expect(run([a])).toBe(1));
for (const [name, patch] of Object.entries({
  unlicensed: { licence: null },
  L0: { maturityLevel: "L0" },
  unreviewed: { source: "ai-generated", tool: "test", prompt: "test" },
  unverified: {
    licence: { ...a.licence, verifiedBy: "UNVERIFIED", verifiedOn: null },
  },
  redistribution: { licence: { ...a.licence, redistributionAllowed: false } },
  concept: { kind: "concept" },
  grade: { maturityLevel: "final" },
}))
  it("rejects " + name, () =>
    expect(() => run([{ ...a, ...patch }])).toThrow(),
  );
it("finds unregistered files", () =>
  expect(() => run([])).toThrow(/unregistered/));
it("rejects duplicate ids", () =>
  expect(() => AssetLedgerSchema.parse([a, a])).toThrow(/duplicate/));
