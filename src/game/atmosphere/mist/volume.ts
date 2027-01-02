import { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
import {
  CascadedShadowGenerator,
  ShaderStore,
  Texture,
  Scene,
} from "../../engine";
import type { DepthRenderer } from "@babylonjs/core/Rendering/depthRenderer";
import { fields, MistState, mistNames } from "./MistState";
const march = `
precision highp float;
varying vec2 vUV;
${fields}
uniform sampler2D sceneZ;
uniform vec4 lensRay;
uniform mat4 axes;
#ifdef CASCADE
uniform highp sampler2DArrayShadow sunDepth;
uniform mat4 nearLight;
uniform mat4 farLight;
float lit(vec3 p){
 vec3 q=(nearLight*vec4(p,1.)).xyz;
 float edge=max(abs(q.x),abs(q.y));
 vec3 f=(farLight*vec4(p,1.)).xyz;
 float a=texture(sunDepth,vec4(q.xy*.5+.5,0.,q.z*.5+.4997));
 float b=texture(sunDepth,vec4(f.xy*.5+.5,1.,f.z*.5+.4997));
 return mix(mix(a,b,smoothstep(.78,.98,edge)),.65,smoothstep(.85,.99,max(abs(f.x),abs(f.y))));
}
#endif
void main(){
 if(vapour.z<=.001 && plume.w<=.001){gl_FragColor=vec4(0.);return;}
 float z=texture2D(sceneZ,vUV).r;
 vec3 dir=mat3(axes)*vec3((2.*vUV-1.)*lensRay.xy,1.);
 float lengthRay=min(420.,z<=0.?420.:z);
 float jitter=textureLod(airAtlas,gl_FragCoord.xy/256.,0.).a;
 float total=0.,shaft=0.;
 float forward=pow(max(0.,dot(normalize(dir),sunMist.xyz)),3.);
 for(int i=0;i<24;i++){
 if(float(i)>=lensRay.z)break;
 float t=(float(i)+.32+.36*jitter)/lensRay.z;
 float d=t*t*lengthRay;
 vec3 p=skyEye+dir*d;
 vec2 mapUV=p.xz/4096.+.5;
 vec2 water=texture2D(airAtlas,mapUV).rg*(1.-smoothstep(.46,.5,max(abs(mapUV.x-.5),abs(mapUV.y-.5))));
 float noise=texture2D(airAtlas,(p.xz-vapour.xy+p.y*.24)/370.).b;
 float density=exp(min(1.5,(45.-p.y)/58.))*(.14+.66*water.x+.55*water.y)*(.48+noise);
 float stepM=2.*t*lengthRay/lensRay.z;
 float base=density*vapour.z*.0016;
 vec3 offset=(p-plume.xyz)*vec3(.07,.09,.07);
 float local=plume.w*.032*exp(-dot(offset,offset))*(.25+noise);
 total+=(base+local)*stepM;
 float visibility=0.;
 #ifdef CASCADE
 if(lensRay.w>.001)visibility=lit(p);
 #endif
 shaft+=visibility*stepM*exp(-d*.025)*(.55+noise);
 }
 gl_FragColor=vec4(1.-exp(-min(1.2,total)),min(1.,shaft*lensRay.w*(.00075+.009*forward)),0.,1.);
}`;
export function volume(scene: Scene, depth: DepthRenderer, type: number) {
  const mist: MistState = scene.metadata.mist,
    cam = scene.activeCamera!,
    engine = scene.getEngine(),
    shadow = mist.shadow;
  const csm = shadow instanceof CascadedShadowGenerator && !engine.isWebGPU;
  ShaderStore.ShadersStore.reachMistPixelShader = march;
  const pass = new PostProcess(
    "Air column",
    "reachMist",
    [...mistNames, "lensRay", "axes", "nearLight", "farLight"],
    ["sceneZ", "airAtlas", "sunDepth"],
    1,
    null,
    Texture.BILINEAR_SAMPLINGMODE,
    engine,
    false,
    csm ? "#define CASCADE" : null,
    type,
  );
  pass.onApply = (e) => {
    const proj = cam.getProjectionMatrix().m;
    e.setFloat4(
      "lensRay",
      1 / proj[0],
      1 / proj[5],
      mist.settings.steps,
      mist.shafts,
    );
    e.setMatrix("axes", cam.getWorldMatrix());
    e.setVector3("skyEye", cam.position);
    e.setVector4("vapour", mist.vapour);
    e.setVector4("plume", mist.plume);
    e.setVector4("sunMist", mist.sunMist);
    e.setTexture("airAtlas", mist.atlas);
    e.setTexture("sceneZ", depth.getDepthMap());
    if (csm) {
      e.setMatrix("nearLight", shadow.getCascadeTransformMatrix(0)!);
      e.setMatrix("farLight", shadow.getCascadeTransformMatrix(1)!);
      e.setDepthStencilTexture("sunDepth", shadow.getShadowMap());
    }
  };
  return pass;
}
