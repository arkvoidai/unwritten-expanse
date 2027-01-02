import { existsSync, readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { bake, names, size } from "../src/game/postfx/grade";
export function gradeAtlas() {
  return Buffer.concat(
    names.map((name, i) => {
      const file = "public/assets/postfx/grade_" + name + ".png";
      if (!existsSync(file)) return bake(i);
      const { width, height, data } = PNG.sync.read(readFileSync(file));
      if (width !== size * size || height !== size)
        throw Error("Expected a 256 by 16 LUT in " + file);
      return data;
    }),
  ).toString("base64");
}
