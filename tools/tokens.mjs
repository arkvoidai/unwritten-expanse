import { readFileSync, writeFileSync } from "node:fs";
const colors = Object.entries(
  JSON.parse(readFileSync("content/art/palette.json")),
).map(([k, v]) => [k, v.value]);
writeFileSync(
  "src/art/tokens.css",
  ":root{" + colors.map(([k, v]) => "--" + k + ":" + v).join(";") + "}\n",
);
writeFileSync(
  "src/art/tokens.ts",
  "export const palette=" +
    JSON.stringify(Object.fromEntries(colors)) +
    " as const;\n",
);
