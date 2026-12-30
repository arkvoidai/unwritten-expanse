import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "tests",
  timeout: 240000,
  webServer: {
    command: "pnpm exec vite preview --port 4190",
    url: "http://localhost:4190",
  },
  use: {
    baseURL: "http://localhost:4190",
    viewport: { width: 900, height: 540 },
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
