import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
import type { Game } from "../src/game/Game";
declare global {
  interface Window {
    game: Game;
  }
}
const hours = [5.75, 7, 9, 12, 15, 17, 18.2, 20.2];
function stats(data: Buffer) {
  const img = PNG.sync.read(data),
    n = img.width * img.height;
  let r = 0,
    g = 0,
    b = 0,
    sq = 0;
  for (let k = 0; k < img.data.length; k += 4) {
    const d = img.data;
    r += d[k];
    g += d[k + 1];
    b += d[k + 2];
    sq += d[k + 1] ** 2;
  }
  return {
    l: (0.21 * r + 0.72 * g + 0.07 * b) / n,
    r: r / n,
    b: b / n,
    variance: sq / n - (g / n) ** 2,
  };
}
for (const phone of [true, false])
  test.describe(phone ? "phone" : "desktop", () => {
    test.use({
      hasTouch: phone,
      viewport: { width: phone ? 640 : 512, height: phone ? 384 : 320 },
    });
    test("solar cycle and shadow cost", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => {
        console.log(e.message);
        errors.push(e.message);
      });
      page.on("console", (m) => {
        if (m.type() === "error") {
          errors.push(m.text());
          console.log(m.text().slice(0, 450));
        }
      });
      // Exercise both water and shadow pipelines even when the CI GPU is software-only.
      await page.addInitScript(
        (tier) => localStorage.setItem("reach-tier", tier),
        phone ? "medium" : "ultra",
      );
      await page.goto("/");
      await page.waitForFunction(() => window.game?.ready, null, {
        timeout: 90000,
      });
      await page.waitForSelector("#load", { state: "detached" });
      expect(await page.evaluate(() => window.game.lighting.phone)).toBe(phone);
      await page.evaluate(() => {
        const g = window.game;
        g.rig.camera.getEngine().stopRenderLoop();
        g.setTimeScale(0);
      });
      const render = async (hour: number, label: string) => {
        const data = await page.evaluate((hour) => {
          const g = window.game,
            scene = g.rig.camera.getScene();
          g.setTimeOfDay(hour);
          scene.render();
          return document.querySelector("canvas")!.toDataURL();
        }, hour);
        const buf = Buffer.from(data.split(",")[1], "base64");
        writeFileSync("test-results/" + label + ".png", buf);
        return buf;
      };
      const measurements = [];
      if (phone)
        for (const hour of hours) {
          const m = stats(await render(hour, "hour" + hour));
          measurements.push(m);
          console.log(hour, m);
        }
      await page.evaluate(() => window.game.setTimeOfDay(8));
      for (const enabled of [false, true]) {
        const result = await page.evaluate(async (enabled) => {
          const g = window.game,
            scene = g.rig.camera.getScene();
          scene.shadowsEnabled = enabled;
          await scene.whenReadyAsync();
          const values = [];
          for (let j = 0; j < 7; j++) {
            scene.render();
            const metrics = g.debug.metrics();
            if (j > 1) values.push(metrics);
            document.querySelector("canvas")!.toDataURL();
          }
          return values;
        }, enabled);
        console.log(JSON.stringify({ phone, enabled, result }));
      }
      if (phone) {
        const fog = await page.evaluate(() => {
          const g = window.game,
            c = g.rig.camera;
          c.position.set(0, 1500, -246);
          c.rotation.set(0, Math.PI, 0);
          g.setTimeOfDay(7);
          return c.getScene().fogColor.asArray();
        });
        const horizon = PNG.sync.read(await render(7, "horizon"));
        const k =
          4 * ((horizon.width * horizon.height) / 2 + horizon.width / 2);
        console.log("horizon", horizon.data.slice(k, k + 3), fog);
        for (let i = 0; i < 3; i++)
          expect(Math.abs(horizon.data[k + i] - fog[i] * 255)).toBeLessThan(12);
        const sun = await page.evaluate(async () => {
          const g = window.game,
            c = g.rig.camera,
            scene = c.getScene();
          const pole = scene.getMeshByName("bark")!.clone("pole", null, true)!;
          // A pooled log source stays disabled if no logs are loaded nearby.
          pole.setEnabled(true);
          const ground = g.field.at(-2, -245);
          pole.scaling.set(1.2, 0.36, 1.2);
          pole.position.set(-2, ground, -245);
          c.position.set(-2, ground + 10, -245);
          c.rotation.set(Math.PI / 2, 0, 0);
          g.setTimeOfDay(8);
          await scene.whenReadyAsync();
          const { sx, sz } = g.atmosphere.current;
          return { sx, sz };
        });
        const base = PNG.sync.read(await render(8, "unshadowed"));
        await page.evaluate(async () => {
          const g = window.game,
            scene = g.rig.camera.getScene();
          g.lighting.shadow.addShadowCaster(scene.getMeshByName("pole")!);
          scene.render();
          await scene.whenReadyAsync();
        });
        const probe = PNG.sync.read(await render(8, "pole"));
        const len = Math.hypot(sun.sx, sun.sz),
          dx = -sun.sx / len,
          dy = sun.sz / len;
        let dark = 0,
          opposite = 0;
        for (let j = 0; j < base.width * base.height; j++) {
          const x = (j % base.width) - base.width / 2,
            y = Math.floor(j / base.width) - base.height / 2;
          const along = x * dx + y * dy;
          if (
            Math.abs(x * dy - y * dx) > 10 ||
            Math.abs(along) < 25 ||
            Math.abs(along) > 120
          )
            continue;
          if (base.data[4 * j + 1] - probe.data[4 * j + 1] > 8) {
            if (along > 0) dark++;
            else opposite++;
          }
        }
        console.log({ dark, opposite });
        expect(dark).toBeGreaterThan(opposite + 20);
      }
      expect(errors).toEqual([]);
      if (phone) {
        for (const m of measurements) expect(m.variance).toBeGreaterThan(12);
        for (let i = 1; i <= 3; i++)
          expect(measurements[i].l).toBeGreaterThan(measurements[i - 1].l);
        for (let i = 4; i < 8; i++)
          expect(measurements[i].l).toBeLessThan(measurements[i - 1].l);
        expect(measurements[7].b).toBeGreaterThan(measurements[7].r);
      }
    });
  });
