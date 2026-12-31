import { expect, it } from "vitest";
import { version } from "./cache";
it("keeps only identical build inputs on the same cache key", () => {
  expect(version("a")).toBe(version("a"));
  expect(version("a")).not.toBe(version("b"));
});
