import { storage } from "./game/config/storage";
import type { Survey } from "./sim/height";
import type { Grove } from "./sim/ecology";
import type { Game } from "./game/Game";
import { record, restart } from "./game/lifecycle";
import { cacheGame } from "./cache";
if (location.pathname.replace(/\/$/, "") === "/dev/art-bible")
  void import("./art/bible");
else {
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
    restart(game?.player, String(reason));
    // The retry is bounded. A tap is always available after a second failure.
    document
      .querySelector<HTMLElement>("#load")
      ?.style.setProperty("pointer-events", "auto");
    window.addEventListener("pointerdown", () => location.reload(), {
      once: true,
    });
  }
  window.addEventListener("error", (e) => fault(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => fault(e.reason));
  const progress = (n: number) => {
    const bar = document.querySelector<HTMLElement>("#load b");
    if (bar) bar.style.width = n + "%";
  };
  async function boot() {
    const worker = new Worker(
      new URL("./game/world/grid.worker.ts", import.meta.url),
      { type: "module" },
    );
    try {
      const grid = new Promise<
        Survey &
          Grove & { karst: Uint8Array; channel: Uint8Array; hydro: Uint8Array }
      >((resolve, reject) => {
        worker.onmessage = (e) =>
          e.data?.error
            ? reject(Error(e.data.error))
            : typeof e.data === "number"
              ? progress(e.data)
              : resolve(e.data);
        worker.onerror = (e) => reject(Error(e.message));
      });
      const caching =
        import.meta.env.PROD &&
        (new URLSearchParams(location.search).get("cache") ??
          storage("reach-cache")) !== "off";
      worker.postMessage({
        base: new URL("./world/", document.baseURI).href,
        enabled: caching,
      });
      progress(9);
      void grid.catch(fault);
      const { Game } = await import("./game/Game");
      game = new Game();
      Object.assign(window, { game });
      await game.start(grid, progress);
    } finally {
      worker.terminate();
    }
  }
  document.addEventListener("playable", () => void cacheGame(), { once: true });
  void boot().catch(fault);
}
