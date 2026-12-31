import { expect, test } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";

test.use({ hasTouch: false, viewport: { width: 512, height: 320 } });
for (const grade of ["medium", "low", "high", "ultra"]) {
  test("surface walk " + grade, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") {
        errors.push(m.text().slice(0, 200));
        console.log(m.text().slice(0, 140));
      }
    });
    await page.addInitScript((t) => {
      localStorage.setItem("reach-tier", t);
    }, grade);
    await page.goto("/");
    await page.waitForFunction(() => window.game?.ready, null, {
      timeout: 70000,
    });
    await page.waitForSelector("#ridge", { state: "detached" });
    const info = await page.evaluate(() => {
      const g = window.game,
        s = g.rig.camera.getScene(),
        lib = s.metadata.library;
      s.getEngine().stopRenderLoop();
      g.setTimeOfDay(10.2);
      return {
        grade: lib.grade,
        bytes: lib.bytes,
        maps: lib.maps.map((x: { name: string }) => x.name),
        ...g.debug.memory(),
      };
    });
    console.log(info);
    expect(info.grade).toEqual(grade === "ultra" ? "high" : grade);
    const poses: [string, number, number, number, number][] = [
      ["wall", 0, 2.18, -4.8, 0.135],
      ["timber", -0.74, 1.6, -1.24, 0],
      ["plaster", 0.6, 1.55, -1.2, 0],
      ["tile", 0.7, 3.23, -1.51, 0.62],
      ["rock", 2.46, 0.59, -1.4, 0],
      ["bark", 3.17, 1.04, -1.25, 0],
      ["moss", -1.74, 0.38, -1.57, 0],
      ["ferns", -1.51, 1.18, -1.41, 0],
    ];
    for (const [label, u, v, w, pitch] of grade === "medium" || grade === "high"
      ? poses
      : [poses[0]]) {
      const url = await page.evaluate(
        async ({ u, v, w, pitch }) => {
          const g = window.game,
            c = g.rig.camera,
            s = c.getScene();
          c.position.set(-6 + u, g.field.at(-6, -240) + v, -240 + w);
          c.rotation.set(pitch, 0, 0);
          s.render();
          await s.whenReadyAsync();
          s.render();
          return document.querySelector("canvas")!.toDataURL();
        },
        { u, v, w, pitch },
      );
      const bytes = Buffer.from(url.split(",")[1], "base64");
      writeFileSync("test-results/" + grade + "-" + label + ".png", bytes);
      const { data } = PNG.sync.read(bytes);
      let a = 0,
        b = 0,
        n = 0;
      for (let i = 0; i < data.length; i += 32) {
        const l = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
        a += l;
        b += l * l;
        n++;
      }
      expect(a / n).toBeGreaterThan(10);
      expect(Math.sqrt(b / n - (a / n) ** 2)).toBeGreaterThan(4);
    }
    expect(errors).toEqual([]);
  });
}
