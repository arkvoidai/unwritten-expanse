import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
test.use({ viewport: { width: 540, height: 348 }, hasTouch: true });
test("walk the court, processional stairs and broken crossing", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text().slice(-410));
      console.log(errors.at(-1));
    }
  });
  await page.addInitScript(() => localStorage.setItem("reach-tier", "low"));
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 150000,
  });
  await page.evaluate(() =>
    window.game.rig.camera.getScene().getEngine().stopRenderLoop(),
  );
  for (const id of [1, 2, 3]) {
    const result = await page.evaluate(async (id) => {
      const g = window.game,
        c = g.rig.camera,
        s = c.getScene(),
        p = g.player,
        m = g.stream;
      const ruins = s.metadata.ruins;
      const { x, y, z } = ruins.poi.find(
        (a: { id: string }) => a.id === "redacted-" + id,
      );
      g.setTimeOfDay(8.5);
      g.teleport(x, z - 10);
      c.position.set(x + 3, y + 3, z - 14);
      c.rotation.set(0.03, -0.19, 0);
      for (let j = 0; j < 600; j++) {
        g.streamAt(x, z, 0, 0, 0);
        if (
          j > 25 &&
          [...m.live].every((t) => t.stage === "active") &&
          !m.queue.jobs.size &&
          !m.terrainBusy &&
          !g.vegetation.stats.busy
        )
          break;
        await new Promise((r) => setTimeout(r, 1));
      }
      g.hero.root.position.set(p.x, p.y, p.z);
      g.vegetation.update(g.hero.root.position, 0.02, false);
      s.render();
      for (let i = 0; i < 12; i++) g.streamAt(x, z, 0, 0, 0);
      s.render();
      await s.whenReadyAsync();
      const shot = () => {
        s.render();
        return document.querySelector("canvas")!.toDataURL();
      };
      let submissions = 0,
        submittedTriangles = 0;
      const listeners = s.meshes
        .filter((o) => ["Redacted ashlar", "Joint ferns"].includes(o.name))
        .map((o) => {
          const mesh = o as import("../src/game/engine").Mesh;
          const token = mesh.onBeforeDrawObservable.add(() => {
            submissions++;
            submittedTriangles +=
              (mesh.getTotalIndices() / 3) *
              Math.max(1, mesh.thinInstanceCount);
          });
          return () => mesh.onBeforeDrawObservable.remove(token);
        });
      const first = shot();
      listeners.forEach((remove) => remove());
      const stats = g.debug.metrics(),
        meshes = s.meshes.filter(
          (o) =>
            ["Redacted ashlar", "Joint ferns"].includes(o.name) &&
            s.getActiveMeshes().contains(o),
        ) as import("../src/game/engine").Mesh[];
      const draws = meshes.length,
        instances = meshes[0]?.thinInstanceCount ?? 0;
      const triangles = meshes.reduce(
        (n, b) =>
          n + (b.getTotalIndices() / 3) * Math.max(1, b.thinInstanceCount),
        0,
      );
      let stuck = 0,
        high = 0;
      for (let j = 0; j < 125; j++) {
        const prev = p.z;
        p.step({
          a: 0,
          b: 1,
          lookX: 0,
          lookY: 0,
          held: false,
          jump: false,
          sprint: false,
        });
        if (p.z - prev < 0.0001) stuck++;
        high = Math.max(high, p.y - y);
      }
      g.hero.root.position.set(p.x, p.y, p.z);
      c.position.set(p.x + 1.4, p.y + 1.83, p.z - 3.5);
      c.rotation.set(-0.1, -0.22, 0);
      if (id === 1) g.setTimeOfDay(17.5);
      const last = shot();
      return {
        first,
        last,
        stats,
        submissions,
        submittedTriangles,
        stuck,
        high,
        travel: p.z - z + 10,
        instances,
        draws,
        triangles,
      };
    }, id);
    const { first, last, ...stats } = result;
    console.log(id, stats);
    for (const [view, url] of Object.entries({ first, last })) {
      const bytes = Buffer.from(url.split(",")[1], "base64");
      writeFileSync(info.outputPath(id + "-" + view + ".png"), bytes);
      const { data } = PNG.sync.read(bytes);
      let a = 0,
        b = 0;
      for (let i = 0; i < data.length; i += 4) {
        a += data[i + 1];
        b += data[i + 1] ** 2;
      }
      expect(
        (b * 4) / data.length - ((a * 4) / data.length) ** 2,
      ).toBeGreaterThan(45);
    }
    expect.soft(stats.stuck).toBe(0);
    expect.soft(stats.travel).toBeGreaterThan(10);
    expect.soft(stats.instances).toBeGreaterThan(15);
    expect.soft(stats.submissions).toBeGreaterThan(0);
    expect.soft(stats.submissions).toBeLessThan(40);
    expect.soft(stats.submittedTriangles).toBeLessThan(150000);
    expect.soft(stats.triangles).toBeLessThan(150000);
    if (id === 2) expect.soft(stats.high).toBeGreaterThan(2.3);
  }
  expect(errors).toEqual([]);
});
