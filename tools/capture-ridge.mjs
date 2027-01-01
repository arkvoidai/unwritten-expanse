// Run against a production preview at the original spawn, with no UI or avatar.
import { chromium } from "@playwright/test";
import { existsSync, writeFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--disable-features=WebGPU",
  ],
});
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  await page.addInitScript(() => localStorage.setItem("reach-tier", "low"));
  await page.goto(process.argv[2] ?? "http://localhost:4250/");
  await page.waitForFunction(() => window.game?.ready, null, {
    timeout: 90000,
  });
  const url = await page.evaluate(async () => {
    const g = window.game,
      s = g.rig.camera.getScene(),
      e = s.getEngine();
    e.stopRenderLoop();
    g.hero.root.setEnabled(false);
    s.getMeshByName("contact").setEnabled(false);
    e.setSize(2160, 1000);
    s.render();
    await s.whenReadyAsync();
    s.render();
    return e.getRenderingCanvas().toDataURL("image/webp", 0.79);
  });
  if (!url.startsWith("data:image/webp")) throw Error("WebP required");
  writeFileSync("src/game/dawn.webp", Buffer.from(url.split(",")[1], "base64"));
} finally {
  await browser.close();
}
