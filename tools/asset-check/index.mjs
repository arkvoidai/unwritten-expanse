import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (!existsSync("public/world/manifest.json"))
  execFileSync("pnpm", ["world:gen"], { stdio: "inherit" });
import { check } from "./check.mjs";
const start = performance.now();
console.log(
  check(),
  "assets checked in",
  (performance.now() - start).toFixed(2),
  "ms",
);
