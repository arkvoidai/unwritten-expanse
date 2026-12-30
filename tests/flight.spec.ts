import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import type { Game } from "../src/game/Game";
declare global {
  interface Window {
    game: Game;
  }
}
test("walk through a split plane and fly the survey", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 90000,
  });
  await page.waitForSelector("#load", { state: "detached" });
  console.log(
    "Spawn",
    await page.evaluate(() => [
      window.game.loadMs,
      window.game.debug.metrics(),
    ]),
  );
  const walk = await page.evaluate(() => {
    const p = window.game.player;
    p.x = -2;
    p.y = p.ground(p.x, p.z);
    let max = 0;
    for (let tick = 0; tick < 55; tick++) {
      const y = p.y;
      p.step({
        a: 1,
        b: 0,
        held: false,
        jump: false,
        sprint: false,
        lookX: 0,
        lookY: 0,
      });
      max = Math.max(max, Math.abs(p.y - y));
    }
    p.vx = 0;
    return { x: p.x, max };
  });
  console.log("crossing", walk);
  expect(walk.x).toBeGreaterThan(1);
  expect(walk.max).toBeLessThan(0.08);
  const path = [
    [0, -246, 87, 0.08, 0.37],
    [-380, -25, 175, 0.56, 0.46],
    [-660, 300, 215, 1.09, 0.48],
    [-495, 690, 175, 1.22, 0.48],
    [-170, 920, 345, 1.74, 0.34],
    [340, 1280, 440, 2.75, 0.56],
    [48, -120, 330, 0, Math.PI / 2],
  ];
  for (let i = 0; i < path.length; i++) {
    await page.evaluate(
      async ({ point, control }) => {
        const [x, z, altitude, yaw, pitch] = point;
        const { player: p, rig } = window.game;
        const camera = rig.camera,
          scene = camera.getScene();
        p.x = x;
        p.z = z;
        p.y = p.ground(x, z);
        const y = p.y + altitude;
        if (control) {
          scene.getMeshByName("sky")!.setEnabled(false);
          scene.clearColor.set(1, 0, 1, 1);
        }
        const handler = scene.onBeforeRenderObservable.add(() => {
          camera.position.set(x, y, z);
          camera.rotation.set(pitch, yaw, 0);
        });
        await new Promise<void>((resolve) => {
          let frames = 0;
          const watcher = scene.onAfterRenderObservable.add(() => {
            if (++frames === 3) {
              watcher.remove();
              resolve();
            }
          });
        });
        Object.assign(window, { removeFlight: () => handler.remove() });
      },
      { point: path[i], control: i === 6 },
    );
    const img = PNG.sync.read(
      await page.screenshot({ path: "test-results/flight" + i + ".png" }),
    );
    console.log(
      "Flight",
      i,
      await page.evaluate(() => window.game.debug.metrics()),
    );
    const counts = new Map<number, number>();
    let pink = 0,
      largest = 0;
    for (let j = 0; j < img.data.length; j += 4) {
      const r = img.data[j],
        g = img.data[j + 1],
        b = img.data[j + 2],
        rgb = r * 65536 + g * 256 + b;
      if (r > 235 && b > 235 && g < 20) pink++;
      const n = (counts.get(rgb) ?? 0) + 1;
      counts.set(rgb, n);
      largest = Math.max(n, largest);
    }
    expect(counts.size).toBeGreaterThan(200);
    expect(largest / (img.width * img.height)).toBeLessThan(0.25);
    if (i === 6) expect(pink).toBe(0);
    await page.evaluate(() =>
      (window as unknown as { removeFlight: () => void }).removeFlight(),
    );
  }
  expect(errors).toEqual([]);
});
