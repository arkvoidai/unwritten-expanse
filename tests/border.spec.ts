import { test } from "@playwright/test";
test("border cost", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 120000,
  });
  console.log(
    await page.evaluate(() => {
      const g = window.game,
        c = g.rig.camera,
        s = c.getScene();
      s.getEngine().stopRenderLoop();
      let peak = 0,
        frame = 0,
        cost = {};
      for (let x = -8; x <= 528; x += 4) {
        const t = performance.now();
        g.streamAt(x, -246, 60, 0, Math.PI / 2);
        if (performance.now() - t > peak) {
          peak = performance.now() - t;
          cost = { ...g.stream.queue.cost };
        }
        if (x % 256 === 0 || x % 256 === 252) {
          c.position.set(x, g.field.at(x, -246) + 3, -246);
          s.render();
          frame = Math.max(frame, g.debug.metrics().frameMs);
        }
      }
      return { peak, frame, cost };
    }),
  );
});
