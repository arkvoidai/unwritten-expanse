import { test, expect } from "@playwright/test";
import type { Arrival } from "../src/game/Arrival";
declare global {
  interface Window {
    arrival?: Arrival;
  }
}

test("play through a delayed survey and stalled GPU adapter without resetting", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 120));
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "gpu", {
      value: { requestAdapter: () => new Promise(() => {}) },
    });
    Object.defineProperty(window, "DecompressionStream", { value: undefined });
    const WorkerClass = window.Worker;
    window.Worker = class extends WorkerClass {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (String(url).includes("grid.worker")) throw Error("blocked worker");
        super(url, options);
      }
    };
  });
  let resume!: () => void;
  const barrier = new Promise<void>((r) => (resume = r));
  await page.route("**/world/folds.bin*", async (route) => {
    await barrier;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.arrival?.active);
  await page.keyboard.down("w");
  await page.waitForFunction(() => (window.arrival?.player.z ?? -246) > -243);
  await page.keyboard.up("w");
  await page.screenshot({ path: "test-results/ridge.png" });
  expect(await page.evaluate(() => !!window.game?.ready)).toBe(false);
  resume();
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 90000,
  });
  await expect(page.locator("#ridge")).toHaveCount(0);
  expect(await page.evaluate(() => window.game.player.z)).toBeGreaterThan(-243);
  expect(errors).toEqual([]);
});

test("blocked WebGL keeps the ridge controllable", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "gpu", { value: undefined });
    const proto = HTMLCanvasElement.prototype;
    proto.getContext = new Proxy(proto.getContext, {
      apply(target, canvas, args) {
        return String(args[0]).includes("webgl")
          ? null
          : Reflect.apply(target, canvas, args);
      },
    });
  });
  await page.goto("/");
  await page.waitForFunction(() => window.arrival?.failed);
  await expect(page.locator("#load")).toHaveCount(0);
  await page.keyboard.down("w");
  await page.waitForFunction(() => (window.arrival?.player.z ?? -246) > -244);
  await page.keyboard.up("w");
  await expect(page.locator("#ridge")).toBeVisible();
});
