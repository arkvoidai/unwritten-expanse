import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  timeout: 480000,
  webServer: {
    command: "pnpm exec vite preview --port 4191",
    url: "http://localhost:4191",
  },
  use: {
    baseURL: "http://localhost:4191",
    viewport: { width: 720, height: 432 },
    hasTouch: true,
    launchOptions: {
      executablePath: existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : undefined,
      args: [
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--disable-features=WebGPU",
      ],
    },
  },
});
