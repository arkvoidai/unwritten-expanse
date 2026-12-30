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
test("ecological transect and 500 metre stream", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 120000,
  });
  await page.evaluate(() =>
    window.game.rig.camera.getEngine().stopRenderLoop(),
  );
  const pattern = await page.evaluate(() => {
    const p = window.game.vegetation.data.plants;
    // Fourier transform of the normalized pair autocorrelation at grid periods.
    let maximum = 0;
    for (const period of [2, 4, 6, 8, 10, 12, 16, 24, 32, 64, 128])
      for (const axis of [0, 2]) {
        let a = 0,
          b = 0,
          n = 0;
        for (let j = 0; j < p.length; j += 10)
          if (p[j + 5] < 5) {
            const phase = (p[j + axis] * Math.PI * 2) / period;
            a += Math.cos(phase);
            b += Math.sin(phase);
            n++;
          }
        maximum = Math.max(maximum, (a * a + b * b - n) / (n * (n - 1)));
      }
    return maximum;
  });
  console.log("grid correlation", pattern);
  expect(pattern).toBeLessThan(0.01);
  const spots: Record<string, number[]> = {
    ridge: [0, -246, 2.9, 0.04, 0.24],
    forest: [-464, 912, 1.65, 1.2, -0.14],
    bamboo: [-16, 848, 1.55, 0.3, -0.16],
    meadow: [-272, 784, 1.15, 0.1, 0.17],
    treeline: [880, 592, 4, 0, 0.1],
  };
  for (const [name, point] of Object.entries(spots)) {
    const result = await page.evaluate(async (point) => {
      const [x, z, h, yaw, pitch] = point,
        g = window.game,
        c = g.rig.camera,
        scene = c.getScene(),
        v = g.vegetation;
      g.setTimeOfDay(9.25);
      g.updateTerrain(x, z);
      do {
        v.tick(x, z);
      } while (v.stats.busy);
      c.position.set(x, g.field.at(x, z) + h, z);
      c.rotation.set(pitch, yaw, 0);
      scene.render();
      await scene.whenReadyAsync();
      scene.render();
      return {
        img: document.querySelector("canvas")!.toDataURL(),
        metrics: g.debug.metrics(),
        plants: v.stats,
      };
    }, point);
    const data = Buffer.from(result.img.split(",")[1], "base64");
    writeFileSync("test-results/" + name + ".png", data);
    const png = PNG.sync.read(data);
    let sum = 0,
      square = 0,
      n = 0;
    for (let j = 0; j < png.data.length; j += 4) {
      const y = png.data[j + 1];
      sum += y;
      square += y * y;
      n++;
    }
    console.log(
      name,
      result.metrics,
      result.plants,
      "deviation",
      Math.sqrt(square / n - (sum / n) ** 2),
    );
    expect(square / n - (sum / n) ** 2).toBeGreaterThan(45);
  }
  const run = await page.evaluate(async () => {
    const g = window.game,
      p = g.player,
      c = g.rig.camera,
      v = g.vegetation,
      scene = c.getScene();
    const input = {
      a: 0,
      b: 1,
      jump: false,
      held: false,
      sprint: false,
      lookX: 0,
      lookY: 0,
    };
    let meters = 0,
      frames = 0,
      peak = 0,
      total = 0,
      spike = 0,
      draws = 0,
      next = 0,
      yaw = 0;
    do {
      v.tick(p.x, p.z);
    } while (v.stats.busy);
    v.stats.peak = 0;
    while (meters < 500 && frames < 12000) {
      const x = p.x,
        z = p.z;
      p.step(input, yaw);
      const step = Math.hypot(p.x - x, p.z - z);
      if (frames % 36 === 35 && step < 0.04) yaw += 1.27;
      meters += step;
      frames++;
      v.tick(p.x, p.z);
      total += v.stats.cpu;
      if (meters >= next) {
        next += 25;
        g.updateTerrain(p.x, p.z);
        c.position.set(p.x, p.y + 1.7, p.z);
        c.rotation.set(0.03, yaw, 0);
        scene.render();
        const m = g.debug.metrics();
        peak = Math.max(peak, v.stats.triangles);
        spike = Math.max(spike, m.frameMs);
        draws = Math.max(draws, m.draws);
      }
    }
    return {
      meters,
      frames,
      x: p.x,
      z: p.z,
      peak,
      draws,
      spike,
      average: total / frames,
      maxSlice: v.stats.peak,
    };
  });
  console.log("stream", run);
  expect(run.meters).toBeGreaterThanOrEqual(500);
  expect(run.average).toBeLessThan(1.5);
  expect(errors).toEqual([]);
});

test("wind and nearby actor deform grass in the shader", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 90000,
  });
  await page.evaluate(() => {
    const g = window.game,
      c = g.rig.camera;
    c.getEngine().stopRenderLoop();
    g.setTimeOfDay(10);
    c.position.set(4, g.field.at(4, -246) + 1.45, -246);
    c.rotation.set(Math.PI / 2, 0, 0);
  });
  async function view(phase: number, push: boolean) {
    const url = await page.evaluate(
      ({ phase, push }) => {
        const g = window.game,
          v = g.vegetation.foliage;
        v.wind.y = phase;
        if (push) v.pushers[1].set(4, g.field.at(4, -246), -246);
        g.rig.camera.getScene().render();
        return document.querySelector("canvas")!.toDataURL();
      },
      { phase, push },
    );
    return PNG.sync.read(Buffer.from(url.split(",")[1], "base64")).data;
  }
  const still = await view(0, false),
    gust = await view(2, false),
    bent = await view(2, true);
  let wind = 0,
    actor = 0;
  for (let i = 1; i < still.length; i += 4) {
    if (Math.abs(still[i] - gust[i]) > 12) wind++;
    if (Math.abs(bent[i] - gust[i]) > 12) actor++;
  }
  console.log("blade response pixels", wind, actor);
  expect(wind).toBeGreaterThan(200);
  expect(actor).toBeGreaterThan(200);
});
