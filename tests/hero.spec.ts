import { fixture } from "../tools/hero/fixture.mjs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
import type { Game } from "../src/game/Game";
declare global {
  interface Window {
    game: Game;
  }
}
test("traveller skin, locomotion sequence and credits", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      console.log(m.text().slice(-350));
      errors.push(m.text());
    }
  });
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 90000,
  });
  await page.waitForSelector("#load", { state: "detached" });
  const rig = await page.evaluate(() => {
    const g = window.game,
      s = g.rig.camera.getScene(),
      h = g.hero;
    s.getEngine().stopRenderLoop();
    const { bones, triangles, bytes } = h.stats;
    const t = performance.now();
    for (let j = 0; j < 1200; j++) h.update(g.player, 1 / 60, 0, 0.1);
    return {
      bones,
      triangles,
      bytes,
      ms: (performance.now() - t) / 1200,
      skin: s.meshes.some(
        (m) => m.skeleton && m.isVerticesDataPresent("matricesWeights"),
      ),
    };
  });
  console.log("rig", rig);
  expect(rig.skin).toBe(true);
  for (const state of ["idle", "run", "jump", "fall", "land"]) {
    const r = await page.evaluate((state) => {
      const g = window.game,
        p = g.player,
        h = g.hero,
        c = g.rig.camera,
        s = c.getScene();
      const input = {
        a: 0,
        b: state === "idle" ? 0 : 1,
        sprint: false,
        held: true,
        jump: state === "jump",
        lookX: 0,
        lookY: 0,
      };
      for (
        let i = 0;
        i < ({ idle: 2, run: 33, jump: 14, fall: 14, land: 480 }[state] ?? 0);
        i++
      ) {
        if (state === "land" && !p.air) break;
        p.step(input);
        input.jump = false;
        h.root.position.set(p.x, p.y - p.immersion, p.z);
        h.update(p, 1 / 60, 0, 0.1);
      }
      c.position.set(p.x + 1.22, p.y + 1.24, p.z - 2.31);
      c.rotation.set(0.125, -0.46, 0);
      g.debug.toggle();
      s.render();
      const log = document.querySelector("aside pre")!.textContent!;
      g.debug.toggle();
      return {
        log,
        history: h.anim.history,
        actual: h.anim.state,
        data: document.querySelector("canvas")!.toDataURL(),
      };
    }, state);
    console.log(state, r.actual, r.history);
    expect(r.actual).toBe(state);
    expect(r.log).toContain(state);
    if (["idle", "run", "jump"].includes(state)) {
      const b = Buffer.from(r.data.split(",")[1], "base64");
      writeFileSync("test-results/hero-" + state + ".png", b);
      expect(new Set(PNG.sync.read(b).data).size).toBeGreaterThan(64);
    }
  }
  await page.keyboard.press("F1");
  await page.getByText("Credits", { exact: true }).tap();
  await expect(page.locator("aside pre").last()).toContainText("Unwritten");
  const file = test.info().outputPath("sample.glb");
  await fixture(file);
  execFileSync("node", ["tools/hero/optimize.mjs", file, dirname(file)]);
  const body = readFileSync(join(dirname(file), "hero.glb"));
  await page.route("**/assets/manifest.json", (route) =>
    route.fulfill({
      json: [
        {
          id: "fixture",
          path: "assets/characters/hero.glb",
          type: "model",
          license: "test",
          author: "test",
          sourceURL: "https://example.org",
          attribution: "test",
          hash: createHash("sha256").update(body).digest("hex"),
          size: body.length,
        },
      ],
    }),
  );
  await page.route("**/assets/characters/hero.glb", (route) =>
    route.fulfill({ body }),
  );
  const loaded = await page.evaluate(async () => {
    const g = window.game,
      h = g.hero,
      s = g.rig.camera.getScene();
    const apply = await h.stats.loader.load(
      s,
      g.lighting.shadow,
      h.root,
      h.anim,
    );
    h.anim.update(0.3, 6, false, 0, false, 0, 0);
    apply({});
    s.render();
    return {
      status: h.stats.loader.status,
      rotation: s.getTransformNodeByName("Spine")?.rotationQuaternion?.z,
      clips: s.animationGroups.length,
    };
  });
  console.log(loaded);
  expect(loaded.status).toContain("2 bones");
  expect(loaded.clips).toBeGreaterThanOrEqual(2);
  expect(Math.abs(loaded.rotation ?? 0)).toBeGreaterThan(0.0001);
  expect(errors).toEqual([]);
});
