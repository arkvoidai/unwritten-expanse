import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { validateManifest } from "../../src/game/assets/manifest.ts";
const list = JSON.parse(readFileSync("assets/ledger.json")).filter(
  (a) =>
    a.path.startsWith("public/") &&
    (!/^public\/world\/colour(1024|2048)\.ktx2$/.test(a.path) ||
      existsSync(a.path)) &&
    !["asset-index", "credits"].includes(a.id),
);
const rows = list.map((a) => {
  const bytes = readFileSync(a.path);
  return {
    id: a.id,
    path: a.path.slice(7),
    type: a.kind,
    license: a.licence.name,
    author: a.author,
    sourceURL: a.licence.url,
    attribution: a.credit || "",
    size: bytes.length,
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
});
writeFileSync(
  "public/assets/manifest.json",
  JSON.stringify(validateManifest(rows), null, 2) + "\n",
);
writeFileSync(
  "public/assets/credits.txt",
  [
    ...new Set(
      rows.map(
        (a) =>
          a.author +
          " · " +
          a.license +
          " " +
          a.attribution +
          "\n" +
          a.sourceURL,
      ),
    ),
  ].join("\n\n") + "\n",
);
