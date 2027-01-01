import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
export function version(text: string) {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}
export function cacheBuild(dir: string, world: string) {
  const index = readFileSync(dir + "/index.html", "utf8");
  const core = readdirSync(dir + "/assets")
    .filter((n) =>
      /^(index|Game|Input|Arrival|dawn|surveyLoader|grid.worker|tile.worker)-.*\.(js|css|webp)$/.test(
        n,
      ),
    )
    .map((n) => "/assets/" + n);
  const terrain = [
    "folds.bin",
    "reach.bin",
    "grove.bin",
    "drainage.bin",
    "water.bin",
    "karst.bin",
    "channel.bin",
    "manifest.json",
    "views.png",
    "fronds.png",
    "colour1024.webp",
    "relief1024.webp",
  ].map((n) => "/world/" + n + "?v=" + world);
  const worker = readFileSync("tools/sw.js", "utf8");
  const id = version(index + world + worker + core.join());
  writeFileSync(
    dir + "/sw.js",
    'const gridCache="reach-grid-' +
      world +
      '",nameOfCache="reach-' +
      id +
      '", urls=' +
      JSON.stringify([...core, ...terrain]) +
      ";\n" +
      worker,
  );
}
