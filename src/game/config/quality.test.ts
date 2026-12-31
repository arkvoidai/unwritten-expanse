import { it, expect } from "vitest";
import { Adaptive, choose } from "./quality";
import { textureBytes } from "../debug/memory";
const profile = {
  renderer: "",
  gpu: true,
  texture: 16384,
  ram: 8,
  cores: 8,
  pixels: 3000000,
  mobile: false,
};
it("selects bounded tiers from synthetic profiles", () => {
  expect(choose(profile)).toBe("ultra");
  expect(choose({ ...profile, mobile: true })).toBe("high");
  expect(choose({ ...profile, mobile: true, gpu: false })).toBe("medium");
  expect(choose({ ...profile, ram: 2 })).toBe("low");
  expect(choose({ ...profile, renderer: "SwiftShader" })).toBe("low");
});
it("holds during turns and steps resolution before groups with asymmetric cooldown", () => {
  const a = new Adaptive();
  const feed = (n: number, t: number, m = false) => {
    for (let i = 0; i < n; i++) a.sample(t, m);
  };
  feed(180, 50, true);
  expect(a.scale).toBe(1);
  feed(1, 50);
  expect(a.scale).toBe(0.95);
  feed(59, 50);
  expect(a.scale).toBe(0.95);
  feed(361, 50);
  expect([a.scale, a.group]).toEqual([0.6, 0]);
  feed(60, 50);
  expect(a.group).toBe(1);
  feed(500, 20);
  expect(a.group).toBe(1);
  feed(170, 20);
  expect(a.group).toBe(0);
  for (let i = 0; i < 3000; i++) a.sample(i % 2 ? 32 : 35, false);
  expect(a.scale).toBe(0.6);
});
it("accounts for faces, layers, precision and mipmaps", () => {
  expect(
    textureBytes({
      width: 16,
      height: 16,
      depth: 2,
      isCube: true,
      generateMipMaps: true,
      samples: 1,
      type: 2,
    }),
  ).toBe(32768);
});
