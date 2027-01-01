import tokens from "./art/tokens.css?inline";
import controls from "./game/input/touch.css?inline";
import type { Arrival } from "./game/Arrival";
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
    clearTimeout(timeout);
    if (!game?.ready) {
      // Only a failed 3D boot uses the emergency renderer. A slow transfer
      // alone must never switch the player to a second visual style.
      void import("./game/Arrival")
        .then(({ Arrival }) => {
          ridge = new Arrival();
          Object.assign(window, { arrival: ridge });
          document.getElementById("load")?.remove();
        })
        .catch(() => retry(reason));
      return;
    }
    retry(reason);
  }
  function retry(reason: unknown) {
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
  let completed = 0;
  const progress = (n: number) => {
    if (n <= completed) return;
    completed = n;
    const bar = document.querySelector<HTMLElement>("#load b");
    if (bar) bar.style.width = n + "%";
  };
  async function boot() {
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
            // The worker closes after its last cache write. Bound its
            // lifetime even on devices with unresponsive storage.
            if (worker) {
              worker.onerror = worker.onmessageerror = null;
              const job = worker;
              setTimeout(() => job.terminate(), 5000);
            }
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
    // Observe a survey failure even while the renderer module is downloading.
    void grid.catch(fault);
    const { Game } = await import("./game/Game");
    if (failed) return;
    game = new Game();
    Object.assign(window, { game });
    await game.start(grid, progress, fault);
  }
  const timeout = window.setTimeout(() => {
    if (!game?.ready && !failed) {
      record("Slow startup");
      // Keep loading and offer a manual retry without obscuring the world.
      document.getElementById("load")?.addEventListener(
        "pointerdown",
        () => {
          if (!game?.ready) restart(game?.player);
        },
        { once: true },
      );
    }
  }, 45000);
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
