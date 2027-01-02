import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
const tier = process.env.WEATHER_TIER ?? "low";
test.use({
  viewport: { width: 384, height: 236 },
  hasTouch: tier === "low" || tier === "medium",
});
test("regional fronts, courtyard stone, lightning, indoor cover and snowfall", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(-450));
  });
  await page.addInitScript((t) => localStorage.setItem("reach-tier", t), tier);
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 150000,
  });
  await page.evaluate(() =>
    window.game.rig.camera.getScene().getEngine().stopRenderLoop(),
  );
  await page.keyboard.press("F1");
  await page.getByText("Weather", { exact: true }).click();
  await expect(page.getByLabel("Reduce flashes")).toBeChecked();
  await page.getByLabel("Reduce flashes").uncheck();
  expect(
    await page.evaluate(() => localStorage.getItem("reach-soft-flash")),
  ).toBe("full");
  await page.getByLabel("Weather type").selectOption("clear");
  await page.keyboard.press("F1");
  const mean: Record<string, number> = {};
  for (const mode of [
    "clear",
    "transition",
    "overcast",
    "rain",
    "storm",
    "hall",
    "snow",
  ] as const) {
    const result = await page.evaluate(async (mode) => {
      const g = window.game,
        c = g.rig.camera,
        s = c.getScene(),
        w = g.weather;
      const p = c.position;
      if (mode === "clear") {
        g.setTimeOfDay(11);
        p.set(0, 154.55, -259);
        c.rotation.set(0.26, Math.PI, 0);
        s.getTransformNodeByName("Blank-born")!.setEnabled(false);
      }
      if (mode === "hall") p.set(0, 154.2, -270);
      if (mode === "snow") {
        g.setTimeOfDay(7);
        let max = 0;
        for (let x = 500; x < 1600; x += 20)
          for (let z = -500; z < 800; z += 20) {
            const y = g.player.ground(x, z);
            const relief = Math.max(
              ...[4, 12, 24, 40].map((d) =>
                Math.abs(g.player.ground(x - d, z) - y),
              ),
            );
            const score = y - 18 * relief;
            if (y > 550 && score > max) {
              p.set(x, y + 3, z);
              max = score;
            }
          }
        c.rotation.set(0.37, -Math.PI / 2, 0);
        g.updateTerrain(p.x, p.z);
        do {
          g.vegetation.tick(p.x, p.z);
        } while (g.vegetation.stats.busy);
      }
      if (mode === "transition") w.force("overcast");
      else if (mode !== "hall" && mode !== "overcast" && mode !== "clear")
        w.force(mode);
      let flashes = 0,
        delay = 0;
      const stop = w.on("thunder", (e) => (delay = e.detail.distance));
      const draw = () => {
        s.render();
        return document.querySelector("canvas")!.toDataURL();
      };
      for (
        let i = 0;
        i < (mode === "transition" ? 10 : mode === "storm" ? 500 : 100);
        i++
      ) {
        w.update(mode === "storm" ? 0.02 : 0.1, p);
        if (w.lightning.brightness > 0) flashes++;
        if (mode === "storm" && w.lightning.brightness > 0.18) break;
      }
      g.waters.update(g.player, 0.05);
      for (let j = 0; j < 32; j++) s.metadata.local.advance(0.1);
      const advance = s.metadata.local.advance;
      if (mode === "hall" || mode === "rain")
        s.metadata.local.advance = () => {};
      s.render();
      await s.whenReadyAsync();
      const first = draw(),
        stats = g.debug.metrics();
      let compare = "";
      if (mode === "transition") {
        w.update(1 / 60, p);
        compare = draw();
      }
      if (mode === "storm")
        for (let i = 0; i < 300; i++) {
          w.update(0.02, p);
          if (w.lightning.brightness > 0) flashes++;
        }
      if (mode === "hall" || mode === "rain") {
        w.rain.mesh.setEnabled(false);
        if (mode === "rain") {
          const lib = s.metadata.library;
          lib.weather.x = 0;
          lib.wetFlow.y = 0;
          lib.wetFlow.z = 0;
        }
        compare = draw();
      }
      s.metadata.local.advance = advance;
      stop();
      return {
        first,
        compare,
        stats,
        flashes,
        delay,
        cover: w.cover,
        intensity: w.state.intensity,
        kind: w.state.precipitation,
        count: w.rain.count,
        y: p.y,
      };
    }, mode);
    const { first, compare, ...data } = result;
    console.log(mode, JSON.stringify(data));
    const bytes = Buffer.from(first.split(",")[1], "base64");
    writeFileSync(info.outputPath(mode + ".png"), bytes);
    const read = (png: PNG, patch = false) => {
      const a = [];
      for (let y = 0; y < png.height; y++)
        for (let x = 0; x < png.width; x++) {
          if (
            patch &&
            (y < png.height * 0.8 || Math.abs(x / png.width - 0.5) > 0.2)
          )
            continue;
          const i = (y * png.width + x) * 4;
          a.push((png.data[i] + png.data[i + 1] + png.data[i + 2]) / 3);
        }
      return a;
    };
    const avg = (a: number[]) => a.reduce((v, n) => v + n, 0) / a.length;
    const a = read(PNG.sync.read(bytes), mode === "rain");
    mean[mode] = avg(a);
    expect(avg(a.map((x) => (x - mean[mode]) ** 2))).toBeGreaterThan(12);
    expect(a.filter((x) => x > 251).length / a.length).toBeLessThan(0.025);
    if (compare) {
      const b = read(
        PNG.sync.read(Buffer.from(compare.split(",")[1], "base64")),
        mode === "rain",
      );
      const delta = avg(a.map((x, i) => Math.abs(x - b[i])));
      console.log(mode, mean[mode], avg(b), delta);
      if (mode === "rain") expect(mean.rain).toBeLessThan(avg(b));
      if (mode === "transition") expect(delta).toBeLessThan(4);
      if (mode === "hall") {
        expect(data.cover).toBe(1);
        expect(delta).toBeLessThan(0.6);
      }
    }
    if (mode === "storm") {
      expect(data.flashes).toBeGreaterThan(0);
      expect(data.flashes * 0.02).toBeLessThanOrEqual(0.34);
      expect(data.delay).toBeGreaterThan(0);
    }
    if (mode === "snow") {
      expect(data.kind).toBe("snow");
      expect(data.count).toBeGreaterThan(0);
    }
    if (tier === "low" || tier === "medium")
      expect(data.count).toBeLessThanOrEqual(1500);
  }
  console.log(mean);
  expect(mean.overcast).toBeLessThan(mean.clear);
  expect(errors).toEqual([]);
});
