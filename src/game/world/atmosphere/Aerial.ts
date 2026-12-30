import { ShaderStore } from "@babylonjs/core";
// Standard, CustomMaterial and PBR go through this include. EXP2 only
// consumes density, leaving the linear start/end components for sun XZ.
const air = `
#ifdef FOG
vec3 airPath=vPositionW-vEyePosition.xyz;
float airRange=max(.001,length(airPath));
float airDepth=airRange*vFogInfos.w;
float valley=exp(-max(0.,vPositionW.y-54.)*.011);
float high=exp(-max(0.,vPositionW.y-150.)*.0009);
float tau=airDepth*(.43+.50*airDepth)*high+valley*airDepth*.87;
float toward=pow(max(0.,dot(airPath.xz/airRange,vFogInfos.yz)),6.);
vec3 scatter=vFogColor+vec3(.125,.067,.024)*toward;
#ifdef PBR
scatter=toLinearSpace(scatter);
#endif
color=vec4(mix(scatter,color.rgb,exp(-tau)),color.a);
#endif
`;
export function installAerial() {
  ShaderStore.IncludesShadersStore.fogFragment = air;
  ShaderStore.IncludesShadersStoreWGSL.fogFragment = air
    .replace(/(vec3|float) (\w+)=/g, "let $2=")
    .replace("let scatter", "var scatter")
    .replaceAll("vec3(", "vec3f(")
    .replaceAll("vec4(", "vec4f(")
    .replaceAll("vPositionW", "fragmentInputs.vPositionW")
    .replaceAll("vEyePosition", "scene.vEyePosition")
    .replaceAll("vFog", "uniforms.vFog")
    .replace(/(\d)\.(?!\d)/g, "$1.0");
}
