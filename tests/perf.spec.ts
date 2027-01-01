import { writeFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import type { Game } from "../src/game/Game";
declare global {
  interface Window {
    game: Game;
  }
}
test("phone budgets", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.addInitScript(() => {
    const times: number[] = [];
    Object.assign(window, { times });
    new PerformanceObserver((list) =>
      times.push(...list.getEntries().map((e) => e.duration)),
    ).observe({ type: "longtask" });
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  expect(await page.locator("#load").innerText()).toBe("");
  await page.screenshot({ path: "test-results/line.png" });
  await page.waitForSelector("#load", { state: "detached", timeout: 150000 });
  expect((await page.locator("body").innerText()).trim()).toBe("");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 150000,
  });
  console.log(
    "boot",
    await page.evaluate(() => {
      const g = window.game,
        s = g.rig.camera.getScene();
      s.getEngine().stopRenderLoop();
      return {
        first: s.metadata.first,
        ready: g.loadMs,
        ...s.metadata.times,
        long: Math.max(...Reflect.get(window, "times")),
        memory: g.debug.memory(),
      };
    }),
  );
  let spot = 0;
  await page.screenshot({ path: "test-results/arrival.png" });
  for (const pose of [
    [0, -246, 2.9, 0.04, 0.24],
    [-464, 912, 1.65, 1.2, -0.14],
    [56, 0, 2, -1.57, 0.07],
    [0, -259, 1.7, Math.PI, -0.12],
    [0, -630, 339, 0, 0.115],
  ]) {
    const m = await page.evaluate(async ([x, z, h, yaw, pitch]) => {
      const g = window.game,
        c = g.rig.camera,
        s = c.getScene(),
        v = g.vegetation;
      g.updateTerrain(x, z);
      do {
        v.tick(x, z);
      } while (v.stats.busy);
      c.position.set(x, z === -630 ? h : g.player.ground(x, z) + h, z);
      c.rotation.set(pitch, yaw, 0);
      s.render();
      await s.whenReadyAsync();
      s.render();
      return {
        ...g.debug.metrics(),
        ...g.debug.memory(),
        frame: document.querySelector("canvas")!.toDataURL(),
      };
    }, pose);
    const { frame, ...stats } = m;
    console.log(pose, stats);
    writeFileSync(
      "test-results/phone-" + spot + ".png",
      Buffer.from(frame.split(",")[1], "base64"),
    );
    expect(m.triangles).toBeGreaterThan(10000);
    expect(m.triangles).toBeLessThanOrEqual(
      [620000, 620000, 710000, 460000, 480000][spot],
    );
    expect(m.draws).toBeLessThanOrEqual([265, 200, 305, 180, 220][spot++]);
    expect(m.textures).toBeLessThanOrEqual(160 * 1048576);
    expect(m.geometry).toBeLessThanOrEqual(64 * 1048576);
    expect(m.animation).toBeLessThanOrEqual(8 * 1048576);
    expect(m.audio).toBeLessThanOrEqual(16 * 1048576);
  }
  const walk = await page.evaluate(() => {
    const g = window.game,
      v = g.vegetation;
    const step = (x: number) => {
      g.updateTerrain(x, -246);
      do {
        v.tick(x, -246);
      } while (v.stats.busy);
    };
    function loop() {
      for (let x = 0; x < 512; x += 16) step(x);
      for (let x = 512; x >= 0; x -= 16) step(x);
      return g.debug.memory();
    }
    return [loop(), loop()];
  });
  console.log("pool", walk);
  expect(walk[1]).toEqual(walk[0]);
  expect(errors).toEqual([]);
});
