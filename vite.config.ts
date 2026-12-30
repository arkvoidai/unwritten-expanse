import { readdirSync } from "node:fs";
const files = (dir: string) =>
  readdirSync("public/assets/" + dir).map((f) => "./assets/" + dir + "/" + f);
export default {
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
