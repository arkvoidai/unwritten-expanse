GAME-FIRST ORDERS (apply to every prompt in this programme)
You are building a real 3D game in this GitHub repository: "The Unwritten Expanse", an original Chinese-inspired cultivation action RPG that runs in the browser. Opening the root URL must drop the player straight into the playable 3D world: no title page, no menu, no capability or status screen, no /dev routes, no dashboards. Only a thin loading bar is allowed. Debug tools exist only as hidden gestures or hotkeys inside the running game (F1 or a three-finger tap). Every prompt must leave the game playable and visibly or audibly better than before; judge your work by playing it (an automated Playwright play-through with screenshots plus unit tests of game logic), not by how many files you created. Inspect the repo first, keep everything that works, and never delete features silently. Touch controls must work at every step because the developer plays on an Android phone with no PC. Docs are limited to docs/GAME_DESIGN.md and a short report in docs/reports/. Colours are natural and believable (see the art direction in each prompt); never use a stylised teal-gold-red fantasy theme. Commit in small logical commits.

Run pnpm install and pnpm dev. Check pnpm test, pnpm build, then pnpm test:e2e with Chromium installed.

## Phase I phone budgets

Keep these ceilings for later prompts. Run `pnpm verify` and `pnpm budget` after building. Use the five fixed cameras in tests/perf.spec.ts with software WebGL 2. Gate counts only. Report overruns and fix the workload without raising thresholds. Replace the meadow with the Hermitage shot when its courtyard exists.

| Scene or resource | Triangle ceiling | Draw ceiling or limit |
|---|---:|---:|
| Start ridge | 620,000 | 265 |
| Forest interior | 620,000 | 200 |
| Lake shore | 710,000 | 305 |
| Courtyard proxy | 460,000 | 180 |
| Spire overlook | 480,000 | 220 |
| All production JavaScript | | 1,600,000 bytes gzipped |
| Assets excluding JS, CSS and HTML | | 32,000,000 bytes |
| Estimated textures / geometry | | 160 / 64 MiB |
| Estimated animation / future audio | | 8 / 16 MiB |
| Device targets | | 30 fps stable, high-end 60 fps, DPR ≤1.5 |
| Startup targets | | 8–12 s cold, 3–5 s repeat, tasks under 200 ms |

Check physical phones separately. Keep diagnostic data local. No startup screens or extra telemetry.
