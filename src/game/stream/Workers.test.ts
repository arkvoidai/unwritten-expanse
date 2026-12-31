import { expect, it, vi } from "vitest";
import { Workers } from "./Workers";
import { manifest } from "../../sim/reach";
import { type Payload } from "../../sim/patch";

it("finishes a failed module request in bounded four-row slices", () => {
  vi.stubGlobal("navigator", { hardwareConcurrency: 2 });
  vi.stubGlobal(
    "Worker",
    class {
      postMessage(data: { cell?: unknown }) {
        if (data.cell) throw Error("Worker unavailable");
      }
      terminate() {}
    },
  );
  try {
    const w = new Workers(new Uint16Array(1025 ** 2).fill(320));
    const cells = manifest([], []),
      tiles: Payload[] = [];
    const done = (data: Payload) => tiles.push(data);
    w.submit({ cell: cells[1], done });
    w.cancel(1);
    w.submit({ cell: cells[0], done });
    for (let i = 0; i < 8; i++) w.step();
    expect(tiles).toHaveLength(0);
    w.step();
    expect(tiles).toHaveLength(1);
    expect(Array.from(tiles[0].p.slice(0, 3))).toEqual([-4096, 10, -4096]);
    expect(tiles[0].p.at(-1)).toBe(-3840);
  } finally {
    vi.unstubAllGlobals();
  }
});
