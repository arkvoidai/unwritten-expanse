import { arrival } from "./tools/arrival";
import { cacheBuild, version } from "./tools/cache";
import { rmSync, readFileSync } from "node:fs";
const world = version(readFileSync("public/assets/manifest.json", "utf8"));
import { createRequire } from "node:module";
import { mkdirSync, copyFileSync, readdirSync } from "node:fs";
const files = (dir: string) =>
  readdirSync("public/assets/" + dir).map((f) => "./assets/" + dir + "/" + f);
export default {
  resolve: {
    alias: [
      {
        find: /^heroMeshopt/,
        replacement: createRequire(import.meta.url).resolve(
          "meshoptimizer/decoder.cjs",
        ),
      },
    ],
  },
  plugins: [
    {
      name: "static-art-route",
      writeBundle({ dir = "dist" }: { dir?: string }) {
        // Full source masks are retained in public/world for generators and tests.
        // The browser reconstructs them from folds and drainage.
        rmSync(dir + "/world/masks.bin", { force: true });
        cacheBuild(dir, world);
        mkdirSync(dir + "/dev/art-bible", { recursive: true });
        copyFileSync(dir + "/index.html", dir + "/dev/art-bible/index.html");
      },
    },
    {
      name: "block-concept-imports",
      resolveId(id: string) {
        if (id.replaceAll("\\", "/").includes("assets/concept/"))
          throw Error("Concept art cannot enter the game");
      },
    },
  ],
  base: "./",
  build: { target: "es2022" },
  define: {
    __BASIS__: JSON.stringify(
      JSON.parse(readFileSync("public/world/surfaces.json", "utf8")).ktx,
    ),
    __ARRIVAL__: JSON.stringify(arrival()),
    __WORLD__: JSON.stringify(world),
    __ASSETS__: JSON.stringify([
      ...files("terrain"),
      ...files("rocks"),
      ...files("characters"),
      ...files("vegetation"),
      ...files("lighting"),
    ]),
  },
};
