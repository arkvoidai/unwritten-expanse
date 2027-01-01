import { test, expect } from "@playwright/test";
import type { Game } from "../src/game/Game";
declare global {
  interface Window {
    game: Game;
  }
}
test("cache, lifecycle, flight and actual WebGL loss", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const wait = async () => {
    await page.waitForFunction(() => window.game?.ready, null, {
      timeout: 150000,
    });
    await page.waitForSelector("#load", { state: "detached" });
  };
  await page.goto("/");
  await wait();
  await page.waitForFunction(
    async () =>
      !!navigator.serviceWorker.controller &&
      !!(await caches.match(
        performance
          .getEntriesByType("resource")
          .find((e) => e.name.includes("views.png"))!.name,
      )),
    null,
    { timeout: 30000 },
  );
  console.log(
    "stored",
    await page.evaluate(async () => [await caches.keys(), window.game.loadMs]),
  );
  await page.reload();
  await wait();
  const repeat = await page.evaluate(() => ({
    ms: window.game.loadMs,
    ...window.game.rig.camera.getScene().metadata.times,
  }));
  console.log("repeat", repeat);
  expect(repeat.hit).toBe(true);
  expect(repeat.groveHit).toBe(true);
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some(
          (e) =>
            e.name.includes("/assets/Game-") &&
            (e as PerformanceResourceTiming).workerStart > 0,
        ),
    ),
  ).toBeTruthy();
  const toggles = await page.evaluate(() => {
    const g = window.game,
      values: boolean[] = [];
    for (const [target, name] of [
      [document, "freeze"],
      [document, "resume"],
      [window, "pagehide"],
      [window, "pageshow"],
    ] as const) {
      target.dispatchEvent(new Event(name));
      values.push(g.paused);
    }
    for (const value of [true, false]) {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
      values.push(g.paused);
    }
    Reflect.deleteProperty(document, "hidden");
    return values;
  });
  expect(toggles).toEqual([true, false, true, false, true, false]);
  await page.setViewportSize({ width: 432, height: 720 });
  await page.waitForFunction(
    () =>
      document.querySelector("canvas")!.height >
      document.querySelector("canvas")!.width,
  );
  await page.setViewportSize({ width: 720, height: 432 });
  await page.keyboard.press("F1");
  await page.getByText("Performance run", { exact: false }).click();
  await expect(page.locator("aside pre").first()).toContainText("p99", {
    timeout: 105000,
  });
  await page.getByText("Copy report").click();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  console.log(report.split("\n").filter((s) => s.includes("Flight")));
  expect(report).toContain("p95");
  const loss = page.waitForEvent("framenavigated", { timeout: 65000 });
  await page.evaluate(() => {
    const g = window.game;
    g.player.x = 3.25;
    g.player.vx = 0;
    document
      .querySelector("canvas")!
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!
      .loseContext();
  });
  await loss;
  await wait();
  expect(await page.evaluate(() => window.game.player.x)).toBeCloseTo(3.25, 1);
  expect(await page.evaluate(() => localStorage.getItem("reach-tier"))).toBe(
    "low",
  );
  expect(errors).toEqual([]);
  await page.goto("/?cache=off");
  await wait();
  await page.waitForFunction(
    async () =>
      !(await caches.keys()).some((k) => k.startsWith("reach-")) &&
      (await navigator.serviceWorker.getRegistrations()).length === 0,
    null,
    { timeout: 20000 },
  );
});
