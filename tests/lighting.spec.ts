import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
test.use({ viewport: { width: 512, height: 320 } });
for (const tier of ["medium", "high", "low", "ultra"]) {
  test.describe(tier, () => {
    test.use({ hasTouch: tier === "medium" || tier === "low" });
    test("Lantern Stair " + tier, async ({ page }) => {
      const phone = tier === "medium" || tier === "low";
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") {
          errors.push(m.text().slice(0, 300));
          console.log(errors.at(-1));
        }
      });
      await page.addInitScript(
        (t) => localStorage.setItem("reach-tier", t),
        tier,
      );
      await page.goto("/");
      await page.waitForFunction(() => window.game?.ready, null, {
        timeout: 90000,
      });
      await page.waitForSelector("#ridge", { state: "detached" });
      if (phone) {
        await page.locator("#lantern").tap();
        await page.waitForFunction(() =>
          window.game.rig.camera
            .getScene()
            .getMeshByName("Traveller lamp")
            ?.isEnabled(),
        );
        await page.keyboard.press("l");
        await page.waitForFunction(
          () =>
            !window.game.rig.camera
              .getScene()
              .getMeshByName("Traveller lamp")
              ?.isEnabled(),
        );
      }
      const cap = await page.evaluate(() => {
        const g = window.game,
          c = g.rig.camera,
          s = c.getScene();
        s.getEngine().stopRenderLoop();
        g.setTimeOfDay(21);
        return s.metadata.local.manager.cap;
      });
      expect(cap).toBe(phone ? 4 : 12);
      const poses: [string, number, number, number, number][] = [
        ["dusk", 18.1, -246, 152.8, -0.105],
        ["night", 22, -248.6, 153.1, -0.09],
        ["court", 22, -258, 154.42, -0.13],
        ["interior", 22, -266.9, 154.42, 0.06],
        ["noon", 12, -267.2, 154.42, 0.15],
      ];
      for (const [label, time, z, y, pitch] of tier === "medium"
        ? poses
        : [poses[1], poses[3]]) {
        const { url, stats } = await page.evaluate(
          async ({ time, z, y, pitch }) => {
            const g = window.game,
              c = g.rig.camera,
              s = c.getScene();
            g.setTimeOfDay(time);
            c.position.set(0, y, z);
            c.rotation.set(pitch, Math.PI, 0);
            s.render();
            await s.whenReadyAsync();
            for (let i = 0; i < 12; i++) s.metadata.local.advance(0.1);
            s.render();
            return {
              url: document.querySelector("canvas")!.toDataURL(),
              stats: {
                ...g.debug.metrics(),
                shadows: s.metadata.shadows,
                active: s.metadata.local.active,
                lightsMs: s.metadata.local.ms,
              },
            };
          },
          { time, z, y, pitch },
        );
        console.log(tier, label, JSON.stringify(stats));
        expect(stats.active).toBeLessThanOrEqual(cap);
        expect(stats.active).toBeGreaterThan(0);
        expect(stats.shadows.filter).toBe(phone ? "PCF" : "PCSS");
        const bytes = Buffer.from(url.split(",")[1], "base64");
        writeFileSync("test-results/" + tier + "-" + label + ".png", bytes);
        const { data, width, height } = PNG.sync.read(bytes);
        let white = 0,
          warm = 0,
          cool = 0,
          total = 0,
          sq = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i],
            g = data[i + 1],
            b = data[i + 2];
          if (Math.min(r, g, b) > 250) white++;
          if (r > 125 && r - b > 45 && r > g) warm++;
          if (b > r + 8 && b > g) cool++;
          total += g;
          sq += g * g;
        }
        const n = width * height;
        expect(white / n).toBeLessThan(0.002);
        expect(sq / n - (total / n) ** 2).toBeGreaterThan(25);
        if (label === "night") {
          expect(warm / n).toBeGreaterThan(0.001);
          expect(cool / n).toBeGreaterThan(0.03);
        }
      }
      const walk = await page.evaluate(() => {
        const g = window.game,
          p = g.player,
          s = g.rig.camera.getScene(),
          mgr = s.metadata.local.manager;
        const intent = {
          a: 0,
          b: 1,
          held: false,
          jump: false,
          sprint: false,
          lookX: 0,
          lookY: 0,
        };
        let peak = 0;
        for (let k = 0; k < 285; k++) {
          p.step(intent, Math.PI);
          mgr.update(1 / 60, p.x, p.y + 1.6, p.z + 3, Math.PI);
          peak = Math.max(
            peak,
            mgr.slots.filter((v: { gain: number }) => v.gain > 0).length,
          );
        }
        return { peak, z: p.z, y: p.y };
      });
      console.log(walk);
      expect(walk.peak).toBeLessThanOrEqual(cap);
      expect(walk.z).toBeLessThan(-268);
      expect(walk.y).toBeCloseTo(152.77, 1);
      expect(errors).toEqual([]);
    });
  });
}
