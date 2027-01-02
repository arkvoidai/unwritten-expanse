import { ShaderStore } from "../../engine";
// Standard, CustomMaterial and PBR go through this include. EXP2 only
// consumes density, leaving the linear start/end components for sun XZ.
export const air = `
#ifdef FOG
vec3 airPath=vPositionW-vEyePosition.xyz;
float airRange=max(.001,length(airPath));
float airDepth=airRange*vFogInfos.w;
#ifdef REACH_RELATIVE
float airAltitude=vPositionW.y+mapOrigin.y;
#else
float airAltitude=vPositionW.y;
#endif
float valley=exp(-max(0.,airAltitude-54.)*.011);
float high=exp(-max(0.,airAltitude-150.)*.0009);
float optical=airDepth*(.43+.50*airDepth)*high+valley*airDepth*.87;
// Along high sightlines most of the path lies above valley aerosols.
float column=(.62+.60*log(1.+airRange*.00096))*vFogInfos.w*1000.;
float slopeDepth=mix(optical,column,smoothstep(820.,2070.,airRange)*smoothstep(96.,510.,airAltitude));
#ifdef OUTER_RANGES
float tau=mix(slopeDepth,column+.44*exp(-max(0.,airAltitude)*.0013),smoothstep(1600.,3100.,airRange));
#else
float tau=slopeDepth;
#endif
#ifdef REACH_HALL
 tau*=1.-.85*room;
#endif
#ifdef REACH_MIST
 #ifdef REACH_RELATIVE
 vec3 endpoint=vPositionW+mapOrigin;
 #else
 vec3 endpoint=vPositionW;
 #endif
 vec3 sampleAir=endpoint-.32*airPath;
 vec2 basinUV=sampleAir.xz/4096.+.5;
 vec2 basin=texture2D(airAtlas,basinUV).rg*(1.-smoothstep(.46,.5,max(abs(basinUV.x-.5),abs(basinUV.y-.5))));
 float wisp=texture2D(airAtlas,(sampleAir.xz-vapour.xy)/370.).b;
 float startY=endpoint.y-airPath.y;
 float span=abs(airPath.y)/58.;
 float integrated=exp(min(1.5,(45.-min(startY,endpoint.y))/58.))*(span<.001?1.-.5*span:(1.-exp(-span))/span);
 float poolDepth=integrated*(.14+.66*basin.r+.55*basin.g)*(.48+wisp);
 vec3 toPool=plume.xyz-endpoint;
 vec3 nearest=toPool+airPath*clamp(-dot(toPool,airPath)/(airRange*airRange),0.,1.);
 float sprayPath=plume.w*exp(-dot(nearest,nearest)*.004)*min(.45,airRange*.015);
 tau+=min(1.45,poolDepth*vapour.z*airRange*.0035)+sprayPath;
 vec2 groundUV=endpoint.xz+sunMist.xz*max(0.,1250.-endpoint.y)/max(.14,sunMist.y);
 float cloudMap=texture2D(airAtlas,(groundUV-vapour.xy)/2400.).b;
 float shadeCloud=smoothstep(.59,.74,cloudMap+vapour.w*.36);
 color.rgb*=1.-.23*shadeCloud*smoothstep(.02,.22,sunMist.y)*step(.001,vapour.w)*step(vFogInfos.w,.02);
#endif
float toward=pow(max(0.,dot(airPath.xz/airRange,vFogInfos.yz)),6.);
vec3 scatter=vFogColor+vec3(.125,.067,.024)*toward;
#ifdef PBR
scatter=toLinearSpace(scatter);
#endif
if(vFogInfos.w>.02){
 vec3 rayWater=airPath/airRange;
 float sunward=clamp(.5+.75*rayWater.y,0.,1.);
 float line=(rayWater.x*37.-rayWater.z*17.)/(2.-rayWater.y);
 float shaft=pow(.5+.5*sin(line+sin(2.7*line)*.21),4.);
 scatter=scatter*(.53+sunward*1.34+.26*shaft)+vec3(.012,.041,.049)*shaft;
 color=vec4(color.rgb*vec3(.48,.87,.91)+scatter*shaft*.12,color.a);
}
color=vec4(mix(scatter,color.rgb,exp(-tau)),color.a);
#endif
`;
export function installAerial() {
  ShaderStore.IncludesShadersStore.fogFragment = air;
  ShaderStore.IncludesShadersStoreWGSL.fogFragment = air.replace(/#ifdef REACH_MIST[\s\S]*?float toward=/,"float toward=")
    .replace(/(vec3|float) (\w+)=/g, "let $2=")
    .replace("let scatter", "var scatter")
    .replaceAll("vec3(", "vec3f(")
    .replaceAll("vec4(", "vec4f(")
    .replaceAll("vPositionW", "fragmentInputs.vPositionW")
    .replaceAll("vEyePosition", "scene.vEyePosition")
    .replaceAll("vFog", "uniforms.vFog")
    .replace(/(\d)\.(?!\d)/g, "$1.0");
}
