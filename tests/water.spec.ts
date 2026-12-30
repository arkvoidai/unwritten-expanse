import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
import type { Game } from "../src/game/Game";
declare global {
  interface Window {
    game: Game;
  }
}
test.use({ viewport: { width: 640, height: 384 }, hasTouch: true });
test("wade and swim the channel, lake and plunge pool", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text());
      console.log(m.text().slice(0, 300));
    }
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 120000,
  });
  await page.evaluate(() => {
    const g = window.game;
    g.rig.camera.getEngine().stopRenderLoop();
    g.setTimeOfDay(8.5);
  });
  const walk = async (z: number) =>
    page.evaluate((z) => {
      const g = window.game,
        p = g.player,
        water = g.water,
        v = g.vegetation;
      const point = water.path.find((a) => a.z === z)!;
      const i = {
        a: 1,
        b: 0,
        held: false,
        jump: false,
        sprint: false,
        lookX: 0,
        lookY: 0,
      };
      p.x = point.x - point.r - 1.8;
      p.z = z;
      p.state = "grounded";
      p.vx = p.vz = p.vy = p.immersion = p.dive = 0;
      p.y = g.field.at(p.x, z);
      do {
        v.tick(p.x, z);
      } while (v.stats.busy);
      let waded = false,
        swam = false;
      for (let j = 0; j < 1600; j++) {
        p.step(i);
        if (String(p.state) === "wading") waded = true;
        if (String(p.state) === "swimming") swam = true;
        if (p.x > point.x - 0.1) break;
      }
      return {
        waded,
        swam,
        state: p.state,
        x: p.x,
        z: p.z,
        error: Math.abs(p.y - water.waterHeightAt(p.x, p.z)),
      };
    }, z);
  async function capture(label: string, point: number[], player = false) {
    const result = await page.evaluate(
      async ({ point, player }) => {
        const g = window.game,
          c = g.rig.camera,
          scene = c.getScene(),
          p = g.player,
          v = g.vegetation;
        const [x, y, z, yaw, pitch] = point;
        const root = scene.getTransformNodeByName("Blank-born")!;
        root.setEnabled(player);
        root.position.set(p.x, p.y - p.immersion, p.z);
        root.rotation.y = p.facing;
        g.updateTerrain(x, z);
        do {
          v.tick(x, z);
        } while (v.stats.busy);
        c.position.set(x, y, z);
        c.rotation.set(pitch, yaw, 0);
        for (let j = 0; j < 3; j++) {
          g.waters.update(p, 0.075);
          scene.render();
        }
        await scene.whenReadyAsync();
        scene.render();
        const visible = g.waters.meshes.filter((m) =>
          scene.getActiveMeshes().contains(m),
        );
        return {
          image: document.querySelector("canvas")!.toDataURL(),
          metrics: g.debug.metrics(),
          under: g.waters.underwater,
          tris: visible.reduce((a, m) => a + m.getTotalIndices() / 3, 0),
        };
      },
      { point, player },
    );
    const data = Buffer.from(result.image.split(",")[1], "base64");
    writeFileSync("test-results/" + label + ".png", data);
    const png = PNG.sync.read(data),
      n = png.width * png.height;
    let r = 0,
      a = 0,
      b = 0,
      q = 0;
    for (let j = 0; j < png.data.length; j += 4) {
      r += png.data[j];
      a += png.data[j + 1];
      b += png.data[j + 2];
      q += png.data[j + 1] ** 2;
    }
    const deviation = Math.sqrt(q / n - (a / n) ** 2);
    console.log(label, result.metrics, result.tris, {
      deviation,
      r: r / n,
      g: a / n,
      b: b / n,
    });
    expect(deviation).toBeGreaterThan(3);
    expect(result.tris).toBeLessThan(40000);
    if (label === "underwater") {
      expect(result.under).toBe(true);
      expect(b).toBeGreaterThan(r * 1.18);
      expect(a).toBeGreaterThan(r * 1.18);
    }
  }
  for (const z of [-114, 0]) {
    const result = await walk(z);
    console.log("crossing", result);
    expect(result.waded && result.swam).toBe(true);
    expect(result.state).toBe("swimming");
    expect(result.error).toBeLessThan(0.04);
    if (z < 0)
      await capture(
        "river",
        [result.x - 4, 37.2, result.z - 3, 0.9, 0.24],
        true,
      );
  }
  await capture("middle", [-4, 40.05, -2, 1, 0.18], true);
  await capture("shore", [-51, 40.75, 0, 0.84, 0.12]);
  const costs = await page.evaluate(() => {
    const g = window.game,
      scene = g.rig.camera.getScene(),
      frames = [];
    for (const on of [false, true]) {
      for (const m of g.waters.meshes) m.setEnabled(on);
      for (let i = 0; i < 4; i++) {
        scene.render();
        if (i) frames.push({ on, ...g.debug.metrics() });
        document.querySelector("canvas")!.toDataURL();
      }
    }
    return frames;
  });
  console.log("costs", JSON.stringify(costs));
  const dive = await page.evaluate(() => {
    const p = window.game.player,
      i = {
        a: 0,
        b: 0,
        held: false,
        jump: false,
        sprint: true,
        lookX: 0,
        lookY: 0,
      };
    for (let j = 0; j < 130; j++) p.step(i);
    return p.dive;
  });
  expect(dive).toBeGreaterThan(2.5);
  await capture("underwater", [-4, 36, -2, 1, 0.24], true);
  const exit = await page.evaluate(() => {
    const p = window.game.player,
      i = {
        a: 0,
        b: 0,
        held: true,
        jump: false,
        sprint: true,
        lookX: 0,
        lookY: 0,
      };
    for (let j = 0; j < 70; j++) p.step(i);
    const surfaced = p.dive === 0;
    i.sprint = i.held = false;
    i.a = 1;
    for (let j = 0; j < 1050; j++) p.step(i);
    return { surfaced, state: p.state, x: p.x };
  });
  console.log("exit", exit);
  expect(exit.surfaced).toBe(true);
  expect(exit.state).not.toBe("swimming");
  await capture("falls", [-42, 45.5, 103, -0.65, -0.45]);
  expect(errors).toEqual([]);
});
