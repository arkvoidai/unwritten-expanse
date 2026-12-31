import { it, expect } from "vitest";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore";
import { guardSoftShadows } from "./ShadowShaders";

it("omits unused PCSS arrays in WebKit's PCF shader and only patches once", () => {
  guardSoftShadows();
  const source = ShaderStore.IncludesShadersStore.shadowsFragmentFunctions;
  const guard = source.indexOf("#if defined(SHADOWPCSS0)");
  expect(guard).toBeGreaterThan(0);
  expect(source.slice(0, guard)).toContain("computeShadowWithCSMPCF");
  expect(source.slice(0, guard)).not.toContain("poissonSamplers");
  expect(source.slice(guard)).toContain("poissonSamplers");
  guardSoftShadows();
  expect(ShaderStore.IncludesShadersStore.shadowsFragmentFunctions).toBe(
    source,
  );
});
