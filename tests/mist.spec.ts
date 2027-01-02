import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
import type { MistState } from "../src/game/atmosphere/mist/MistState";
const tier = process.env.MIST_TIER || "medium";
test.use({
  viewport: { width: 384, height: 236 },
  hasTouch: tier === "medium" || tier === "low",
});
test("Air columns, sun projection and spray at fixed cameras", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(-400));
  });
  await page.addInitScript((t) => localStorage.setItem("reach-tier", t), tier);
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 150000,
  });
  await page.evaluate(() =>
    window.game.rig.camera.getScene().getEngine().stopRenderLoop(),
  );
  const strength: number[] = [];
  for (const place of ["valley", "falls"])
    for (const hour of [7, 10, 12, 18]) {
      const r = await page.evaluate(
        async ({ place, hour }) => {
          const g = window.game,
            c = g.rig.camera,
            s = c.getScene(),
            v = g.vegetation,
            m: MistState = s.metadata.mist;
          g.setTimeOfDay(hour);
          const [x, y, z, yaw, pitch] =
            place === "falls"
              ? [-42, 45.5, 103, -0.65, -0.45]
              : [0, g.player.ground(0, -246) + 3, -246, 0.04, 0.24];
          if (hour === 7) {
            g.updateTerrain(x, z);
            do {
              v.tick(x, z);
            } while (v.stats.busy);
            c.position.set(x, y, z);
            c.rotation.set(pitch, yaw, 0);
            s.getTransformNodeByName("Blank-born")!.setEnabled(false);
          }
          const draw = () => {
            g.waters.update(g.player, 0.05);
            s.render();
          };
          draw();
          await s.whenReadyAsync();
          const canvas = document.querySelector("canvas")!;
          const shot = () => {
            draw();
            return canvas.toDataURL();
          };
          const first = shot(),
            second = shot(),
            count = m.live + s.getActiveParticles(),
            a = m.vapour.z;
          const stats = {
            ...g.debug.metrics(),
            count,
            steps: m.settings.steps,
            ms: s.metadata.shadows.ms,
          };
          let baseline = "",
            off = null;
          if (hour === 7) {
            m.enabled = false;
            baseline = shot();
            off = g.debug.metrics();
            m.enabled = true;
          }
          return {
            first,
            second,
            baseline,
            off,
            stats,
            a,
            finite: [a, m.disk.u, m.disk.v, m.shafts, m.drop].every(
              Number.isFinite,
            ),
          };
        },
        { place, hour },
      );
      expect(r.finite).toBe(true);
      expect(r.stats.count).toBeGreaterThan(0);
      expect(r.stats.count).toBeLessThan(800);
      if (tier === "medium" || tier === "low")
        expect(r.stats.steps).toBeLessThanOrEqual(12);
      strength.push(r.a);
      function decode(url: string, name: string) {
        const data = Buffer.from(url.split(",")[1], "base64");
        if (name)
          writeFileSync(
            info.outputPath(place + "-" + hour + name + ".png"),
            data,
          );
        return PNG.sync.read(data);
      }
      const { data, width, height } = decode(r.first, "-air");
      const next = decode(r.second, "").data;
      const off = r.baseline ? decode(r.baseline, "-off").data : null;
      const luma = (p: Buffer, i: number) =>
        0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2];
      let delta = 0,
        low = 0,
        high = 0,
        total = 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const j = (y * width + x) * 4;
          delta += Math.abs(luma(data, j) - luma(next, j));
          total += luma(data, j);
          if (off && x > 0.35 * width && x < 0.65 * width) {
            const l =
              (luma(data, j) - luma(off, j)) / (width * 0.3 * height * 0.14);
            if (y > 0.37 * height && y < 0.51 * height) low += l;
            if (y > 0.1 * height && y < 0.24 * height) high += l;
          }
        }
      delta /= width * height;
      console.log(
        place,
        hour,
        JSON.stringify({ delta, low, high, on: r.stats, off: r.off }),
      );
      expect.soft(delta).toBeLessThan(6);
      expect(total / (width * height)).toBeGreaterThan(5);
      if (place === "valley" && hour === 7)
        expect.soft(low).toBeGreaterThan(high);
    }
  expect(strength[0]).toBeGreaterThan(strength[1]);
  expect(strength[3]).toBeGreaterThan(strength[2]);
  const ray = await page.evaluate(() => {
    const g = window.game,
      c = g.rig.camera,
      s = c.getScene(),
      m: MistState = s.metadata.mist;
    g.setTimeOfDay(7);
    const { sx, sy, sz } = g.atmosphere.current;
    c.rotation.set(-Math.asin(sy), Math.atan2(sx, sz), 0);
    s.render();
    const centre = { ...m.disk, radial: m.radial };
    const sun = document.querySelector("canvas")!.toDataURL();
    c.rotation.y += 0.15;
    s.render();
    const left = m.disk.u;
    c.rotation.y += Math.PI;
    s.render();
    const away = m.radial;
    const { x, y, z } = g.waters.audio.waterfall;
    c.position.set(x, y + 2, z - 7);
    c.rotation.set(-0.2, 0, 0);
    s.render();
    const near = m.drop,
      plunge = document.querySelector("canvas")!.toDataURL();
    s.metadata.device.adapt.postLoss = 5;
    s.render();
    return { centre, left, away, sun, near, plunge, shed: m.drop };
  });
  writeFileSync(
    info.outputPath("sun.png"),
    Buffer.from(ray.sun.split(",")[1], "base64"),
  );
  writeFileSync(
    info.outputPath("plunge.png"),
    Buffer.from(ray.plunge.split(",")[1], "base64"),
  );
  expect(ray.near).toBeGreaterThan(0);
  expect(ray.shed).toBe(0);
  expect(ray.centre.u).toBeCloseTo(0.5, 2);
  expect(ray.centre.v).toBeCloseTo(0.5, 2);
  expect(ray.centre.radial).toBeGreaterThan(0);
  expect(ray.left).toBeLessThan(0.5);
  expect(ray.away).toBe(0);
  expect(errors).toEqual([]);
});
