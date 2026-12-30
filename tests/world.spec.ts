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
    let sum = 0,
      sq = 0,
      n = 0;
    for (let k = 0; k < png.data.length; k += 16) {
      const b = png.data[k];
      sum += b;
      sq += b * b;
      n++;
    }
    expect(sq / n - (sum / n) ** 2).toBeGreaterThan(130);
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
  await touch("touchStart", 420);
  await touch("touchMove", 345);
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
  const saved = page.waitForEvent("download");
  await page.getByText("Capture PNG").tap();
  const file = await saved;
  expect(file.suggestedFilename()).toBe("Veilspine.png");
  await file.saveAs("test-results/capture.png");
  await page.keyboard.press("F1");
  await expect(page.locator("aside")).toBeHidden();
  expect(errors).toEqual([]);
});
