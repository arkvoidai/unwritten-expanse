import { test, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
test.use({ viewport: { width: 480, height: 288 } });
test("diagonal cell coverage, budgets and return to spawn", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 120000,
  });
  await page.keyboard.press("F8");
  await page.keyboard.down("w");
  await page.waitForFunction(
    () => window.game.fast && window.game.player.z > -241,
  );
  await page.keyboard.up("w");
  await page.keyboard.press("F8");
  await page.keyboard.press("F1");
  await page.getByLabel("Teleport X").fill("-3900");
  await page.getByLabel("Teleport Z").fill("-3900");
  await page.getByRole("button", { name: "Teleport" }).click();
  expect(await page.evaluate(() => window.game.player.x)).toBeLessThan(-3890);
  await page.keyboard.press("F1");
  await page.evaluate(() =>
    window.game.rig.camera.getScene().getEngine().stopRenderLoop(),
  );
  const loops = [];
  for (const speed of [8.5, 60]) {
    const stats = await page.evaluate(async (speed) => {
      const g = window.game,
        c = g.rig.camera,
        s = c.getScene(),
        m = g.stream;
      const settle = async (x: number, z: number) => {
        for (let i = 0; i < 600; i++) {
          g.streamAt(x, z, 0, 0, 0);
          if (
            i > 25 &&
            !m.terrainBusy &&
            [...m.live].every((t) => t.stage === "active") &&
            !g.vegetation.stats.busy &&
            !m.queue.jobs.size
          )
            break;
          await new Promise((r) => setTimeout(r, 1));
        }
      };
      await settle(-3900, -3900);
      const times: number[] = [],
        frames: number[] = [],
        shots: string[] = [];
      let gaps = 0,
        falls = 0,
        next = 0,
        peak = 0,
        peakBytes = 0,
        peakRate = 0,
        geometry = 0,
        last = m.uploaded,
        over = m.overruns;
      const v = speed / Math.SQRT2;
      for (let i = 0; i <= (7800 * 30) / v; i++) {
        const x = -3900 + (i * v) / 30;
        const floor = g.field.at(x, x);
        c.position.set(x, floor + 42, x);
        c.rotation.set(0.23, 0.78, 0);
        g.streamAt(x, x, v, v, 0.78);
        const id = Math.floor(x / 256) + 16;
        if (m.cells[id * 33].stage !== "active") gaps++;
        if (!Number.isFinite(floor)) falls++;
        // Probe the real controller at each step along the survey line.
        // Reseed at each point so unscalable cliffs cannot stall the route.
        if (speed === 8.5) {
          const p = g.player;
          p.x = p.z = x;
          p.y = floor;
          p.state = "grounded";
          p.vx = p.vz = v;
          p.vy = 0;
          p.step({
            a: 1,
            b: 1,
            sprint: true,
            jump: false,
            held: false,
            lookX: 0,
            lookY: 0,
          });
          if (
            !Number.isFinite(p.y) ||
            p.y < g.field.at(p.x, p.z) - 0.02 ||
            Math.hypot(p.x - x, p.z - x) > 0.2
          )
            falls++;
        }
        times.push(m.ms);
        peak = Math.max(peak, m.queue.jobs.size);
        peakBytes = Math.max(peakBytes, m.bytes);
        if (i % 30 === 0) {
          peakRate = Math.max(peakRate, m.uploaded - last);
          last = m.uploaded;
        }
        if (i % 60 === 0) await new Promise((r) => setTimeout(r, 0));
        if ((i * speed) / 30 >= next) {
          next += 1000;
          g.teleport(x, x);
          if (Math.abs(x) > 2048) {
            const terrain = s.meshes.find(
              (mesh) =>
                mesh.name === "Upland" &&
                mesh.isEnabled() &&
                mesh
                  .getBoundingInfo()
                  .boundingBox.intersectsPoint(
                    c.position.clone().set(x, floor, x),
                  ),
            );
            if (!terrain) throw Error("No fine surface at " + x);
            const indices = terrain.getIndices()!;
            if (indices[1] !== 1 || indices[2] !== 33)
              throw Error("Ground faces away from camera");
          }
          g.hero.root.position.set(x, floor, x);
          g.vegetation.update(g.hero.root.position, 0.033, false);
          s.render();
          await s.whenReadyAsync();
          s.render();
          frames.push(g.debug.metrics().frameMs);
          geometry = Math.max(geometry, g.debug.memory().geometry);
          shots.push(document.querySelector("canvas")!.toDataURL());
        }
      }
      times.sort((a, b) => a - b);
      const overruns = m.overruns - over;
      g.teleport(0, -246);
      await settle(0, -246);
      return {
        speed,
        shots,
        gaps,
        falls,
        peak,
        peakBytes,
        peakRate,
        geometry,
        overruns,
        n: times.length,
        p95: times[Math.floor(times.length * 0.95)],
        p99: times[Math.floor(times.length * 0.99)],
        max: times.at(-1),
        engine: Math.max(...frames),
        queue: m.queue.peak,
        home: [
          m.bytes,
          m.live.size,
          g.player.space.cells.size,
          g.debug.memory().chunks,
          g.debug.memory().meshes,
          g.debug.memory().geometry,
        ],
        memory: g.debug.memory(),
      };
    }, speed);
    const { shots, ...numbers } = stats;
    console.log(numbers);
    loops.push(stats.home);
    for (const [i, url] of shots.entries()) {
      const b = Buffer.from(url.split(",")[1], "base64");
      writeFileSync(
        (process.env.SHOTS??"test-results")+"/reach-" +
          speed +
          "-" +
          String(i).padStart(2, "0") +
          ".png",
        b,
      );
      const { data } = PNG.sync.read(b);
      let min = 255,
        max = 0;
      for (let j = 1; j < data.length; j += 16) {
        min = Math.min(min, data[j]);
        max = Math.max(max, data[j]);
      }
      expect(max - min).toBeGreaterThan(16);
    }
    expect(stats.geometry).toBeLessThanOrEqual(64 * 1048576);
    expect(stats.falls).toBe(0);
    expect(stats.gaps).toBe(0);
  }
  expect(loops[1]).toEqual(loops[0]);
  expect(errors).toEqual([]);
});
