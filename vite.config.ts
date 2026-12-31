import { mkdirSync, copyFileSync, readdirSync } from "node:fs";
const files = (dir: string) =>
  readdirSync("public/assets/" + dir).map((f) => "./assets/" + dir + "/" + f);
export default {
  plugins: [
    {
      name: "static-art-route",
      writeBundle({ dir = "dist" }: { dir?: string }) {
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
    __ASSETS__: JSON.stringify([
      ...files("terrain"),
      ...files("rocks"),
      ...files("characters"),
      ...files("vegetation"),
    ]),
  },
};
