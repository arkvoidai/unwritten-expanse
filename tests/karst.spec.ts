import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
import type { Game } from "../src/game/Game";
declare global {
  interface Window {
    game: Game;
  }
}

test.use({ hasTouch: true, viewport: { width: 720, height: 432 } });
test("approach Cloud Gate, survey both skylines and sprint into the rim", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(-360));
  });
  await page.addInitScript(() => localStorage.setItem("reach-tier", "medium"));
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 90000,
  });
  const setup = await page.evaluate(() => {
    const g = window.game,
      s = g.rig.camera.getScene();
    s.getEngine().stopRenderLoop();
    return {
      phone: g.lighting.phone,
      load: g.loadMs,
      rocks: g.rocks.objects.length,
    };
  });
  console.log(setup);
  expect(setup.phone).toBeTruthy();
  async function capture(name: string, point: number[], sky = false) {
    const result = await page.evaluate(async (point) => {
      const [x, y, z, yaw, pitch, hour] = point;
      const g = window.game,
        c = g.rig.camera,
        s = c.getScene(),
        v = g.vegetation;
      g.setTimeOfDay(hour);
      g.updateTerrain(x, z);
      do {
        v.tick(x, z);
      } while (v.stats.busy);
      c.position.set(x, y, z);
      c.rotation.set(pitch, yaw, 0);
      for (let j = 0; j < 3; j++) s.render();
      const active = s.getActiveMeshes();
      let triangles = 0,
        draws = 0;
      for (const o of g.rocks.objects) {
        const m = o.levels[o.choice];
        if (m && active.indexOf(m) >= 0) {
          triangles += m.getTotalIndices() / 3;
          draws++;
        }
      }
      const ridges = s.getMeshByName("Outer ranges")!;
      return {
        triangles,
        draws,
        ranges: active.indexOf(ridges) >= 0 ? ridges.getTotalIndices() / 3 : 0,
        mesh: g.rocks.objects[3].choice,
        scene: g.debug.metrics(),
        bed: g.field.at(x, z),
        data: document.querySelector("canvas")!.toDataURL(),
      };
    }, point);
    const { data, ...stats } = result;
    console.log(name, JSON.stringify(stats));
    const buf = Buffer.from(data.split(",")[1], "base64");
    writeFileSync("test-results/" + name + ".png", buf);
    const png = PNG.sync.read(buf);
    let a = 0,
      b = 0,
      run = 0,
      longest = 0;
    for (let y = 0; y < png.height; y++) {
      let lo = 255,
        hi = 0;
      for (let x = 0; x < png.width; x++) {
        const value = png.data[4 * (x + y * png.width) + 1];
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
        a += value;
        b += value * value;
      }
      if (y > png.height * 0.27 && y < png.height * 0.66) {
        run = hi - lo <= 4 ? run + 1 : 0;
        longest = Math.max(longest, run);
      }
    }
    const n = png.width * png.height;
    expect(Math.sqrt(b / n - (a / n) ** 2)).toBeGreaterThan(4);
    expect(point[1]).toBeGreaterThan(stats.bed);
    expect(stats.triangles + stats.ranges).toBeLessThan(300000);
    if (sky) {
      expect(stats.ranges).toBeGreaterThan(0);
      expect(longest).toBeLessThan(13);
    } else if (name !== "rim") expect(stats.triangles).toBeGreaterThan(0);
    return stats.mesh;
  }
  expect(await capture("gate", [-142, 119, -30, -0.21, -0.28, 9])).toBe(0);
  expect(await capture("towers", [0, 162, -181, -0.37, -0.09, 7])).toBe(1);
  expect(await capture("pillars", [0, 339, -630, 0, 0.115, 7])).toBe(3);
  await capture("eastRange", [0, 1010, -250, 1.25, -0.045, 9], true);
  await capture("westRange", [0, 1190, -250, -1.8, -0.05, 16], true);
  const walk = await page.evaluate(() => {
    const g = window.game,
      p = g.player,
      h = g.field;
    // Select a gentle shoulder immediately below a steep stretch of the rim.
    let start = 0,
      z = 0;
    for (let j = -680; j <= 680 && !start; j += 16)
      for (let i = 3650; i < 3880; i += 2) {
        if (
          h.slope(i, j) < 0.54 &&
          h.at(i + 76, j) - h.at(i, j) > 107 &&
          !p.space.queryCapsule(i, h.at(i, j), j, 0.4, 2)
        ) {
          start = i;
          z = j;
          break;
        }
      }
    p.x = start;
    p.z = z;
    p.y = h.at(start, z);
    p.state = "grounded";
    p.vx = p.vy = p.vz = 0;
    const i = {
      a: 1,
      b: 0,
      sprint: true,
      jump: false,
      held: false,
      lookX: 0,
      lookY: 0,
    };
    let furthest = start,
      slid = false;
    for (let j = 0; j < 1800; j++) {
      p.step(i);
      furthest = Math.max(furthest, p.x);
      slid ||= String(p.state) === "sliding";
    }
    return { start, furthest, slid, x: p.x, y: p.y, z: p.z };
  });
  console.log("edge walk", walk);
  expect(walk.start).toBeGreaterThan(3600);
  expect(walk.furthest).toBeGreaterThan(walk.start + 1);
  expect(walk.furthest).toBeLessThan(4041);
  expect(walk.slid).toBe(true);
  await capture("rim", [walk.x, walk.y + 2, walk.z, -0.85, -0.11, 8]);
  expect(errors).toEqual([]);
});
