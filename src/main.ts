import type { Survey } from "./sim/height";
import type { Grove } from "./sim/ecology";
if (location.pathname.replace(/\/$/, "") === "/dev/art-bible") {
  void import("./art/bible");
} else {
  const progress = (n: number) =>
    (document.querySelector("b")!.style.width = n + "%");
  const worker = new Worker(
    new URL("./game/world/grid.worker.ts", import.meta.url),
    { type: "module" },
  );
  const grid = new Promise<
    Survey &
      Grove & { karst: Uint8Array; channel: Uint8Array; hydro: Uint8Array }
  >((resolve, reject) => {
    worker.onmessage = (e) =>
      typeof e.data === "number" ? progress(e.data) : resolve(e.data);
    worker.onerror = reject;
  });
  worker.postMessage(new URL("./world/", document.baseURI).href);
  progress(9);

  void import("./game/Game")
    .then(({ Game }) => {
      const game = new Game();
      Object.assign(window, { game });
      return game.start(grid, progress);
    })
    .finally(() => worker.terminate());
}
