# Laptop and phone startup

On the original heaven.arkvoid.com build, Playwright WebKit reported 34 fragment shader compilation errors and never reached game.ready. The WebGL compiler counted unused Poisson arrays against its sampler limit. Guarding the PCSS code leaves the existing PCF shadows intact. Recheck ShadowShaders.ts on Babylon upgrades.

The first script includes a small survey of the starting ridge and touch styles. The lightweight canvas shares the controller and input with Babylon. Its terrain outside the starting trail is approximate and full collision, water and vegetation arrive with the 3D scene. The full download still happens in the background. A stalled adapter falls back to WebGL. If both graphics APIs fail, only ridge movement is available. Use F1 or tap with three fingers to retry after failure.

## Development measurements

Linux software rendering with laptop user agents, single local preview trials during development. Times include navigation. These are diagnostics, not device guarantees.

| Browser | First ridge controls | Full scene |
|---|---:|---:|
| WebKit | 0.25 s | 5.35 s |
| Chromium | 0.45 s | 10.28 s |

Both keyboard runs carried movement into the full world. The new Playwright startup tests passed with delayed data, blocked worker, missing native decompression, stalled adapter and disabled WebGL. Run `pnpm verify`, `pnpm budget` and `pnpm exec playwright test tests/startup.spec.ts tests/recovery.spec.ts tests/world.spec.ts` for regression coverage.

Physical macOS, Windows, Android and hardware WebGPU remain UNVERIFIED. Open the root in a new tab, hold W or drag the left thumb control immediately, turn while moving and check that the same position persists as detail appears. Repeat after closing the tab to test cache reuse.
