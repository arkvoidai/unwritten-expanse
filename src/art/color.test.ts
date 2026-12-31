import { expect, it } from "vitest";
import { contrast, linear, srgb } from "./color";
import { palette } from "./tokens";
import colors from "../../content/art/palette.json";
it("linearises all bytes and recovers sRGB", () => {
  for (let n = 0; n < 256; n++)
    expect(srgb(linear(n / 255))).toBeCloseTo(n / 255, 7);
  expect(linear(0.5)).toBeCloseTo(0.214041, 6);
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
});
it("enforces AA on every permitted text pair", () => {
  for (const [key, c] of Object.entries(colors)) {
    expect(palette[key as keyof typeof palette]).toBe(c.value);
    for (const bg of c.on)
      expect(
        contrast(c.value, palette[bg as keyof typeof palette]),
      ).toBeGreaterThanOrEqual(4.5);
  }
});
