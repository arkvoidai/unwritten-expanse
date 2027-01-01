import { it, expect } from "vitest";
import { unpackGrove } from "./groveCache";
import { side, stride } from "../../sim/ecology";
it("validates cached vegetation boundaries before transferring a grove", () => {
  const index = new Uint32Array(side * side + 1);
  const rows = new Float32Array(stride * 2);
  rows[0] = 7.25;
  index[index.length - 1] = 2;
  expect(unpackGrove(index.buffer, rows.buffer)?.plants[0]).toBe(7.25);
  expect(unpackGrove(index.buffer.slice(4), rows.buffer)).toBeUndefined();
  expect(unpackGrove(index.buffer, rows.buffer.slice(4))).toBeUndefined();
  index[4] = 1;
  expect(unpackGrove(index.buffer, rows.buffer)).toBeUndefined();
});
