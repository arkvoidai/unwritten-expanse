import { test, expect } from "@playwright/test";
import type { Arrival } from "../src/game/Arrival";
declare global {
  interface Window {
    arrival?: Arrival;
  }
}

test("first playable frame uses the full world even with a delayed survey and stalled adapter", async ({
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
  await page.setViewportSize({ width: 390, height: 752 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() =>
    performance
      .getEntriesByType("resource")
      .some((r) => r.name.includes("dawn-") && r.duration >= 0),
  );
  await expect(page.locator("#load")).toBeVisible();
  await expect(page.locator("#ridge,section")).toHaveCount(0);
  await page.keyboard.press("w");
  await page.screenshot({ path: "test-results/loading-portrait.png" });
  await page.setViewportSize({ width: 720, height: 432 });
  await page.screenshot({ path: "test-results/loading-wide.png" });
  expect(await page.evaluate(() => !!window.game?.ready)).toBe(false);
  resume();
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 90000,
  });
  await page.waitForSelector("#load", { state: "detached" });
  await expect(page.locator("#ridge")).toHaveCount(0);
  await expect(page.locator("#jump")).toBeVisible();
  const boot = await page.evaluate(() => {
    const g = window.game,
      scene = g.rig.camera.getScene();
    return {
      baked: scene.metadata.times.baked,
      first: scene.metadata.first,
      ready: g.loadMs,
      hero: g.hero.root
        .getChildMeshes()
        .some((mesh) => mesh.isEnabled() && mesh.isReady(true)),
      renderer: performance
        .getEntriesByType("resource")
        .filter((r) => r.name.includes("/assets/Game-")).length,
    };
  });
  console.log("delayed startup", boot);
  expect(boot.baked).toBe(true);
  expect(boot.hero).toBe(true);
  expect(boot.first).toBeLessThanOrEqual(boot.ready);
  expect(boot.renderer).toBe(1);
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((r) => r.name.includes("/Arrival-")),
    ),
  ).toBe(false);
  expect(await page.evaluate(() => window.game.player.z)).toBeCloseTo(-246);
  await page.screenshot({ path: "test-results/first-world.png" });
  await page.keyboard.down("w");
  await page.waitForFunction(() => window.game.player.z > -243);
  await page.keyboard.up("w");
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

test("a terrain worker going silent after progress recovers the full game", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 520 });
  await page.addInitScript(() => {
    const RealWorker = window.Worker;
    window.Worker = class extends RealWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (String(url).includes("grid.worker")) {
          this.addEventListener(
            "message",
            (e) => {
              if (typeof e.data !== "number" || e.data > 28)
                e.stopImmediatePropagation();
            },
            true,
          );
        }
      }
    };
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 120000,
  });
  await page.waitForSelector("#load", { state: "detached" });
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((r) => r.name.includes("surveyLoader-")),
    ),
  ).toBe(true);
  await expect(page.locator("#ridge")).toHaveCount(0);
  await expect(page.locator("#jump")).toBeVisible();
  const z = await page.evaluate(() => window.game.player.z);
  const client = await page.context().newCDPSession(page);
  for (const [type, y] of [
    ["touchStart", 407],
    ["touchMove", 320],
  ] as const)
    await client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: [{ id: 1, x: 63, y }],
    });
  await page.waitForFunction((z) => window.game.player.z > z + 0.3, z, {
    timeout: 30000,
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await page.screenshot({ path: "test-results/worker-recovered.png" });
  expect(errors).toEqual([]);
});
