import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { AssetLedgerSchema } from "../../content-schema/AssetLedgerSchema.mjs";
export function check(root = ".") {
  const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
  const ledger = AssetLedgerSchema.parse(read("assets/ledger.json"));
  const manifest = read("content/art/runtime.json");
  if (!Array.isArray(manifest) || new Set(manifest).size !== manifest.length)
    throw Error("runtime manifest");
  const paths = new Set(ledger.map((a) => a.path));
  function walk(dir) {
    for (const f of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = dir + "/" + f.name;
      if (f.isSymbolicLink()) throw Error("symlink " + path);
      if (f.isDirectory()) {
        walk(path);
        continue;
      }
      if (
        path === "assets/ledger.json" ||
        (f.name === ".gitkeep" && !readFileSync(join(root, path)).length)
      )
        continue;
      if (!paths.delete(path)) throw Error("unregistered " + path);
    }
  }
  walk("assets");
  walk("public");
  if (paths.size) throw Error("missing files " + [...paths]);
  for (const id of manifest) {
    const a = ledger.find((a) => a.id === id);
    if (!a || a.maturityLevel === "L0" || !a.path.startsWith("public/"))
      throw Error("invalid runtime asset " + id);
  }
  for (const a of ledger)
    if (a.path.startsWith("public/") && !manifest.includes(a.id))
      throw Error("public file outside manifest " + a.id);
  return ledger.length;
}
