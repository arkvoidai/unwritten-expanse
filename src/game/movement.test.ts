import ts from "typescript";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { NullEngine, Scene, Vector3 } from "@babylonjs/core";
import { CameraRig } from "./player/CameraRig";
import { CharacterController, Intent } from "../sim/motion";
import { Heightfield } from "../sim/height";
it("keeps explicit allocations outside hot methods", () => {
  const methods = new Set([
    "step",
    "queryCapsule",
    "queryRay",
    "floor",
    "cast",
    "update",
    "look",
    "at",
  ]);
  const sites: string[] = [];
  for (const file of [
    "sim/motion",
    "sim/space",
    "sim/orbit",
    "sim/height",
    "game/player/CameraRig",
  ]) {
    const tree = ts.createSourceFile(
      file,
      readFileSync("src/" + file + ".ts", "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    function visit(n: ts.Node, hot = false) {
      if (ts.isMethodDeclaration(n)) hot = methods.has(n.name.getText(tree));
      if (
        hot &&
        (ts.isNewExpression(n) ||
          ts.isObjectLiteralExpression(n) ||
          ts.isArrayLiteralExpression(n) ||
          ts.isArrowFunction(n))
      )
        sites.push(n.getText(tree));
      ts.forEachChild(n, (c) => visit(c, hot));
    }
    visit(tree);
  }
  expect(sites).toEqual([]);
});
it("measures fixed step plus full orbit on the container CPU", () => {
  const engine = new NullEngine(),
    scene = new Scene(engine),
    rig = new CameraRig(scene),
    pos = new Vector3(),
    h = new Heightfield();
  const p = new CharacterController((x, z) => h.at(x, z)),
    i = new Intent();
  for (let x = -6; x <= 6; x += 2)
    p.space.addCollider({
      kind: "cylinder",
      x,
      z: p.z - 2,
      bottom: 145,
      top: 156,
      radius: 0.25,
    });
  const start = performance.now();
  for (let j = 0; j < 30000; j++) {
    i.a = j % 120 < 60 ? 1 : -1;
    p.step(i);
    pos.set(p.x, p.y, p.z);
    rig.look(i);
    rig.update(p, pos, 1 / 60, false);
  }
  console.log("controller + CameraRig ms", (performance.now() - start) / 30000);
  expect(Number.isFinite(rig.camera.position.y)).toBe(true);
  engine.dispose();
});
