import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import type { Game } from "../src/game/Game";
import { gzipSync } from "node:zlib";
declare global {
  interface Window {
    game: Game;
  }
}
test("play the Reach", async ({ page }) => {
  const errors: string[] = [],
    downloads: Promise<number>[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") {
      console.log(m.text().slice(0, 500));
      errors.push(m.text());
    }
  });
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on("response", (r) =>
    downloads.push(
      r
        .body()
        .then((b) => gzipSync(b).length)
        .catch(() => 0),
    ),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 60000,
  });
  await page.waitForSelector("#load", { state: "detached" });
  expect((await page.locator("body").innerText()).trim()).toBe("");
  console.log(
    "gzip bytes",
    (await Promise.all(downloads)).reduce((a, b) => a + b, 0),
  );
  async function snap(i: number) {
    const png = PNG.sync.read(
      await page.screenshot({ path: "test-results/view" + i + ".png" }),
    );
    const colors = new Set<number>();
    let sum = 0,
      sq = 0,
      n = 0;
    for (let k = 0; k < png.data.length; k += 16) {
      const b =
        0.21 * png.data[k] + 0.72 * png.data[k + 1] + 0.07 * png.data[k + 2];
      colors.add(png.data.readUInt32BE(k));
      sum += b;
      sq += b * b;
      n++;
    }
    // Compare relative luminance contrast so shaded trees and sunlit ridges
    // can share the test. Absolute bounds exclude black frames and dithering.
    const mean = sum / n,
      deviation = Math.sqrt(sq / n - mean * mean);
    expect(mean).toBeGreaterThan(12);
    expect(deviation).toBeGreaterThan(6);
    expect(deviation / mean).toBeGreaterThan(0.16);
    expect(colors.size).toBeGreaterThan(1000);
    console.log(
      "position",
      i,
      await page.evaluate(() => {
        const { player: p, debug } = window.game;
        return [p.x, p.y, p.z, debug.metrics()];
      }),
    );
    expect(
      await page.evaluate(() => {
        const p = window.game.player;
        return Math.abs(p.y - p.ground(p.x, p.z));
      }),
    ).toBeLessThan(0.05);
  }
  await snap(0);
  for (const [i, key] of ["w", "d"].entries()) {
    const [x, z] = await page.evaluate(() => [
      window.game.player.x,
      window.game.player.z,
    ]);
    await page.keyboard.down(key);
    await page.waitForFunction(
      ([x, z]) =>
        Math.hypot(window.game.player.x - x, window.game.player.z - z) > 3,
      [x, z],
    );
    await page.keyboard.up(key);
    await snap(i + 1);
  }
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, y?: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type: type as "touchMove",
      touchPoints: y ? [{ x: 140, y, id: 1 }] : [],
    });
  const start = await page.evaluate(() => window.game.player.z);
  await touch("touchStart", 355);
  await touch("touchMove", 280);
  await page.waitForFunction((z) => window.game.player.z > z + 3, start);
  await touch("touchEnd");
  await snap(3);
  await page.locator("#jump").tap();
  await page.waitForFunction(() => window.game.player.air);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [1, 2, 3].map((id) => ({ id, x: 100 + id * 110, y: 80 })),
  });
  await touch("touchEnd");
  await expect(page.locator("aside")).toBeVisible();
  await page.getByLabel("Time", { exact: true }).fill("20");
  expect(await page.evaluate(() => window.game.atmosphere.time)).toBe(20);
  await page.keyboard.press("BracketRight");
  expect(await page.evaluate(() => window.game.atmosphere.time)).toBe(21);
  await page.getByLabel("Time", { exact: true }).fill("7");
  const saved = page.waitForEvent("download");
  await page.getByText("Capture PNG").tap();
  const file = await saved;
  expect(file.suggestedFilename()).toBe("Veilspine.png");
  await file.saveAs("test-results/capture.png");
  await page.keyboard.press("F1");
  await expect(page.locator("aside")).toBeHidden();
  await page.waitForFunction(() => !window.game.player.air);
  await page.evaluate(() => {
    const buttons = Array.from({ length: 16 }, (_, i) => ({
      pressed: i === 10,
    }));
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [
        null,
        { mapping: "standard", axes: [1, 0, 0.3, 0], buttons },
      ],
    });
  });
  await page.waitForFunction(
    () => window.game.player.speed > 7 && window.game.rig.yaw > 0,
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, "getGamepads", { value: () => [] }),
  );
  await page.waitForFunction(() => window.game.player.speed < 0.01);
  for (const kind of ["cliff", "trees"]) {
    await page.evaluate((kind) => {
      const { player: p, rig } = window.game;
      const g = p.ground;
      for (let z = -290; z < 280; z += 2)
        for (let x = -190; x <= 190; x += 2) {
          const y = g(x, z);
          if (
            Math.abs(g(x + 0.5, z) - g(x - 0.5, z)) +
              Math.abs(g(x, z + 0.5) - g(x, z - 0.5)) >
              0.9 ||
            p.space.queryCapsule(x, y, z, 0.35, 2)
          )
            continue;
          const hit = p.space.queryRay(x, y + 1.26, z, 0.29, 0.6, -3.45, 0.21);
          if (
            kind === "trees"
              ? hit < 0.5 || hit > 0.88 || g(x, z - 3) > y + 1
              : hit < 1 || g(x, z - 3) < y + 2.4
          )
            continue;
          p.x = x;
          p.z = z;
          p.y = y;
          p.heading = p.facing = 0;
          rig.yaw = 0;
          rig.eye = y + 1.26;
          rig.pitch = 0.175;
          return;
        }
      throw Error("missing pose");
    }, kind);
    await page.waitForFunction(() => window.game.rig.boom.fraction < 0.98);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await snap(kind === "trees" ? 5 : 4);
  }
  expect(errors).toEqual([]);
});
