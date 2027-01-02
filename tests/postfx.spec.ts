import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
test.use({ viewport: { width: 352, height: 216 } });
test("Compare the same scene buffer through each image pass", async ({
  page,
}, info) => {
  test.setTimeout(1200000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.addInitScript(() => localStorage.setItem("reach-tier", "medium"));
  await page.goto("/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 160000,
  });
  await page.evaluate(() =>
    window.game.rig.camera.getScene().getEngine().stopRenderLoop(),
  );
  const times: Record<string, number[]> = {};
  const poses = [
    [0, -246, 2.9, 0.04, 0.24],
    [-464, 912, 1.65, 1.2, -0.14],
    [56, 0, 2, -1.57, 0.07],
    [0, -259, 1.7, Math.PI, -0.12],
    [0, -630, 339, 0, 0.115],
  ];
  for (const [i, pose] of poses.entries())
    for (const hour of [7, 12, 18.1, 22]) {
      const result = await page.evaluate(
        async ({ pose, hour }) => {
          const [x, z, h, yaw, pitch] = pose;
          const g = window.game,
            c = g.rig.camera,
            s = c.getScene(),
            fx = g.post,
            v = g.vegetation;
          g.setTimeOfDay(hour);
          if (hour === 7) {
            g.updateTerrain(x, z);
            do {
              v.tick(x, z);
            } while (v.stats.busy);
            c.position.set(x, z === -630 ? h : g.player.ground(x, z) + h, z);
            c.rotation.set(pitch, yaw, 0);
            s.render();
            await s.whenReadyAsync();
          }
          for (let n = 0; n < 12; n++) s.metadata.local.advance(0.1);
          fx.gameplay.forest = g.field.forest(x, z);
          s.render();
          const canvas = document.querySelector("canvas")!,
            gl = canvas.getContext("webgl2")!;
          const shots: Record<string, string> = { final: canvas.toDataURL() };
          const timings: Record<string, number> = {};
          const last = c._postProcesses.filter(Boolean).at(-1)!;
          const buf = new Uint8Array(4);
          function capture(key: string) {
            const start = performance.now();
            s.postProcessManager.directRender([last]);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
            timings[key] = performance.now() - start;
            shots[key] = canvas.toDataURL();
          }
          capture("base");
          fx.bypass = true;
          capture("original");
          fx.bypass = false;
          fx.split = true;
          capture("split");
          fx.split = false;
          for (const p of Object.keys(fx.state) as (keyof typeof fx.state)[]) {
            const old = fx.state[p];
            fx.state[p] = !old;
            if (p === "dof") {
              fx.state.dof = true;
              fx.gameplay.mode = "dialogue";
            }
            capture(p);
            fx.gameplay.mode = "play";
            fx.state[p] = old;
          }
          return {
            shots,
            timings,
            bytes: fx.bytes,
            pressure: fx.pressure,
            finite: [fx.gameplay.forest, g.atmosphere.current.exposure].every(
              Number.isFinite,
            ),
          };
        },
        { pose, hour },
      );
      expect(result.finite).toBe(true);
      for (const [key, t] of Object.entries(result.timings))
        (times[key] ??= []).push(t);
      const pixels: Record<string, PNG> = {};
      for (const [key, url] of Object.entries(result.shots)) {
        const data = Buffer.from(url.split(",")[1], "base64");
        writeFileSync(
          info.outputPath(i + "-" + hour + "-" + key + ".png"),
          data,
        );
        const img = (pixels[key] = PNG.sync.read(data));
        let white = 0,
          bright = 0;
        for (let n = 0; n < img.data.length; n += 4) {
          const [r, g, b] = [img.data[n], img.data[n + 1], img.data[n + 2]];
          if (Math.min(r, g, b) >= 254) white++;
          if (r + g + b > 35) bright++;
        }
        expect
          .soft(white / (img.width * img.height), key + " clipping")
          .toBeLessThan(0.005);
        expect
          .soft(bright / (img.width * img.height), key + " black")
          .toBeGreaterThan(0.05);
      }
      const { data, width, height } = pixels.base;
      const raw = pixels.original.data;
      if (i === 3 && hour === 22)
        expect(
          data.equals(pixels.bloom.data),
          "lanterns should exceed the HDR threshold",
        ).toBe(false);
      let errors = 0;
      for (let n = 0; n < data.length; n += 4) {
        // An 8-bit capture loses chroma where HDR channels saturate. Use
        // the same film shoulder without the colour grade at those pixels.
        const ref = raw[n] === 255 || raw[n + 1] === 255
          ? pixels.grade.data
          : raw;
        if (Math.abs(data[n] - data[n + 1] - ref[n] + ref[n + 1]) > 55)
          errors++;
      }
      expect
        .soft(errors / (width * height), "unexpected chroma drift")
        .toBeLessThan(0.001);
      if (i === 4 && hour === 12) {
        // Check flat runs in the upper sky. Dither should break quantisation plateaus.
        let longest = 0,
          run = 0;
        for (let y = 1; y < height * 0.15; y++) {
          const n = (width * y + Math.floor(width * 0.5)) * 4;
          run =
            data[n] === data[n - width * 4] &&
            data[n + 1] === data[n + 1 - width * 4] &&
            data[n + 2] === data[n + 2 - width * 4]
              ? run + 1
              : 0;
          longest = Math.max(longest, run);
        }
        console.log("flat sky run", longest);
        expect(longest).toBeLessThan(10);
      }
      console.log(i, hour, result.bytes, result.pressure, errors);
    }
  console.log(
    "median resolve + readback ms",
    Object.fromEntries(
      Object.entries(times).map(([k, a]) => [k, a.sort((a, b) => a - b)[10]]),
    ),
  );
  expect(errors).toEqual([]);
});
