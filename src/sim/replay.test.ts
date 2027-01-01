import { expect, it } from "vitest";
import { populate, replay } from "./ecology";
import { Heightfield } from "./height";
import { Water } from "./water";
it("replays every seeded plant and exclusion without drifting random draws", () => {
  const h = new Heightfield(
    new Float32Array(16).fill(150),
    new Uint8Array(112),
  );
  h.maps.fill(155, 48, 64);
  const water = new Water(
    [{ x: 0, z: 0, y: 0, r: 5, speed: 0, depth: 1, type: "lake" }],
    () => 0,
  );
  water.bankDistance = (x) => (x < 0 ? 1 : 10);
  const bytes = new Uint8Array(1024 * 14);
  const original = populate(h, 17, 14, water, bytes);
  expect(bytes.some((v) => v > 16)).toBe(true);
  const actual = replay(h, bytes, 17, 14)!;
  expect(actual.offsets).toEqual(original.offsets);
  expect(
    Buffer.from(actual.plants.buffer).equals(
      Buffer.from(original.plants.buffer),
    ),
  ).toBe(true);
  expect(replay(h, bytes.subarray(1), 17, 14)).toBeUndefined();
  bytes[1] = 255;
  expect(replay(h, bytes, 17, 14)).toBeUndefined();
});
