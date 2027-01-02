import {airMap} from "./tools/world-gen/mist";
import {gradeAtlas} from "./tools/grade";
import { arrival } from "./tools/arrival";
import { cacheBuild, version } from "./tools/cache";
import { rmSync, readFileSync, writeFileSync } from "node:fs";
const world = version(readFileSync("public/assets/manifest.json", "utf8"));
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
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
        // Discover the renderer and foliage in the HTML response. Keep the
        // independent art reference route free of game downloads.
        const html = dir + "/index.html";
        const index = readFileSync(html, "utf8");
        const early = readdirSync(dir + "/assets")
          .filter((name) => /^Game-.*\.js$/.test(name))
          .map((name) => `<link rel="modulepreload" href="./assets/${name}">`);
        for (const file of ["views.png", "fronds.png"])
          early.push(
            `<link rel="preload" as="image" ${file === "views.png" ? "crossorigin" : ""} href="./world/${file}?v=${world}">`,
          );
        writeFileSync(
          html,
          index.replace(
            "</head>",
            `<script>if(location.pathname==="/")document.head.insertAdjacentHTML("beforeend",${JSON.stringify(early.join(""))})</script></head>`,
          ),
        );
        cacheBuild(dir, world);
        mkdirSync(dir + "/dev/art-bible", { recursive: true });
        writeFileSync(dir + "/dev/art-bible/index.html", index);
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
    __AIR__: JSON.stringify(airMap()),
    __GRADE__: JSON.stringify(gradeAtlas()),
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
      ...(existsSync("public/assets/weather") ? files("weather") : []),
      ...(existsSync("public/assets/ruins") ? files("ruins") : []),
    ]),
  },
};
