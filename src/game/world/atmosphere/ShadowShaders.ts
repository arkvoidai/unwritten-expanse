import "@babylonjs/core/Shaders/ShadersInclude/shadowsFragmentFunctions";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore";

// WebKit validates even unused array arguments against its sampler limit.
// Babylon 8 includes the PCSS kernels in PCF-only shaders. Keep them behind
// the same light flags as their call sites, leaving native WGSL untouched.
export function guardSoftShadows() {
  const store = ShaderStore.IncludesShadersStore;
  const glsl = store.shadowsFragmentFunctions;
  const start = glsl.indexOf("const vec3 PoissonSamplers32");
  const end = glsl.lastIndexOf("#endif\n#endif");
  const guard =
    "#if defined(SHADOWPCSS0) || defined(SHADOWPCSS1) || defined(SHADOWPCSS2) || defined(SHADOWPCSS3)";
  if (start < 0 || end <= start || glsl.includes(guard)) return;
  store.shadowsFragmentFunctions =
    glsl.slice(0, start) +
    guard +
    "\n" +
    glsl.slice(start, end) +
    "#endif\n" +
    glsl.slice(end);
}
