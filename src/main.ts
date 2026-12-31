import tokens from "./art/tokens.css?inline";
import controls from "./game/input/touch.css?inline";
import { Arrival } from "./game/Arrival";
import { storage } from "./game/config/storage";
import type { Survey } from "./sim/height";
import type { Grove } from "./sim/ecology";
import type { Game } from "./game/Game";
import { record, restart } from "./game/lifecycle";
import { cacheGame } from "./cache";
const style = document.createElement("style");
style.textContent = tokens + "\n" + controls;
document.head.append(style);
if (location.pathname.replace(/\/$/, "") === "/dev/art-bible")
  void import("./art/bible");
else {
  let ridge: Arrival | undefined;
  let game: Game | undefined,
    failed = false;
  function fault(reason: unknown) {
    record(reason);
    if (
      failed ||
      (game?.ready && !/memory|allocation|context lost/i.test(String(reason)))
    )
      return;
    failed = true;
    if (ridge?.active) {
      ridge.failed = true;
      document.getElementById("load")?.remove();
      return;
    }
    restart(game?.player, String(reason));
    // The retry is bounded. A tap is always available after a second failure.
    document
      .querySelector<HTMLElement>("#load")
      ?.style.setProperty("pointer-events", "auto");
    window.addEventListener("pointerdown", () => location.reload(), {
      once: true,
    });
  }
  window.addEventListener("error", (e) =>
    game?.ready ? fault(e.error ?? e.message) : record(e.message),
  );
  window.addEventListener("unhandledrejection", (e) =>
    game?.ready ? fault(e.reason) : record(e.reason),
  );
  const progress = (n: number) => {
    const bar = document.querySelector<HTMLElement>("#load b");
    if (bar) bar.style.width = n + "%";
  };
  async function boot() {
    try {
      ridge = new Arrival();
      Object.assign(window, { arrival: ridge });
    } catch (error) {
      record(error);
    }
    // Paint the local ridge before evaluating the engine bundle.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    const base = new URL("./world/", document.baseURI).href;
    const enabled =
      import.meta.env.PROD &&
      (new URLSearchParams(location.search).get("cache") ??
        storage("reach-cache")) !== "off";
    type Grid = Survey &
      Grove & { karst: Uint8Array; channel: Uint8Array; hydro: Uint8Array };
    function load() {
      return new Promise<Grid>((resolve, reject) => {
        let worker: Worker | undefined;
        let fallback = false;
        const local = () => {
          if (fallback) return;
          fallback = true;
          clearTimeout(timer);
          worker?.terminate();
          record("Using local terrain decode");
          import("./game/world/surveyLoader")
            .then((m) => m.generate(base, enabled, progress))
            .then(resolve, reject);
        };
        const timer = setTimeout(local, 5000);
        try {
          worker = new Worker(
            new URL("./game/world/grid.worker.ts", import.meta.url),
            { type: "module" },
          );
          worker.onerror = (e) => {
            e.preventDefault();
            local();
          };
          worker.onmessageerror = local;
          worker.onmessage = ({ data }) => {
            clearTimeout(timer);
            if (typeof data === "number") {
              progress(data);
              return;
            }
            worker?.terminate();
            if (data.error) reject(Error(data.error));
            else resolve(data);
          };
          worker.postMessage({ base, enabled });
        } catch {
          local();
        }
      });
    }
    progress(9);
    const grid = load();
    void grid.catch(fault);
    const { Game } = await import("./game/Game");
    if (failed) return;
    game = new Game();
    Object.assign(window, { game });
    await game.start(grid, progress, ridge);
  }
  const timeout = window.setTimeout(() => {
    if (!game?.ready && ridge?.active) {
      record("Slow startup");
      document.getElementById("load")?.remove();
      ridge.failed = true;
    }
  }, 25000);
  window.addEventListener("online", () => {
    if (ridge?.failed && ridge.active) restart(ridge.player);
  });
  document.addEventListener(
    "playable",
    () => {
      clearTimeout(timeout);
      Reflect.deleteProperty(window, "arrival");
      ridge = undefined;
      void cacheGame();
    },
    { once: true },
  );
  void boot().catch(fault);
}
