import { Color3, Scene, Vector3, Vector4 } from "@babylonjs/core";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import { AtmosphereState } from "../atmosphere/AtmosphereState";
import { atlas } from "./Atlas";
export async function leaves(scene: Scene, state: AtmosphereState) {
  const m = new CustomMaterial("living foliage", scene);
  m.diffuseTexture = await atlas(scene);
  m.specularColor = Color3.Black();
  m.backFaceCulling = false;
  m.transparencyMode = 1;
  m.alphaCutOff = 0.27;
  const wind = new Vector3(),
    season = new Vector3(1, 1, 1),
    light = new Vector4();
  const pushers = Array.from({ length: 4 }, () => new Vector3(1e5, 0, 1e5));
  for (let i = 0; i < 4; i++) m.AddUniform("actor" + i, "vec3", pushers[i]);
  state.subscribe((s) => {
    wind.x = s.windX;
    wind.z = s.windZ;
    light.set(s.sx, s.sy, s.sz, s.flux);
  });
  m
    .AddAttribute("plantInfo")
    .AddUniform("mapOrigin", "vec3", scene.activeCamera!.position)
    .AddUniform("breeze", "vec3", wind)
    .AddUniform("season", "vec3", season)
    .AddUniform("sunRay", "vec4", light)
    .Vertex_Definitions(
      `
 attribute vec4 plantInfo;
 varying vec4 foliage;
 vec2 repel(vec3 p,vec3 actor){
 vec2 d=p.xz-actor.xz;
 return d*(1.-smoothstep(.15,.93,length(p-actor)));
 }`,
    )
    .Vertex_After_WorldPosComputed(
      `
 vec3 root=finalWorld[3].xyz;
 float h=max(0.,worldPos.y-root.y);
 float phase=dot(root.xz+mapOrigin.xz,vec2(.47,.61))+breeze.y;
 float gust=.6*sin(phase)+.42*sin(phase*.39+breeze.y);
 float blade=step(11.5,plantInfo.w);
 float leaf=step(.02,uv.x)*step(.13,uv.x+1.-uv.y);
 worldPos.xz+=breeze.xz*(gust*(.0021*h*h+.07*blade*color.a)+leaf*.031*color.a*sin(phase*4.+position.x*3.));
 if(blade>.5){
 vec2 shove=repel(worldPos.xyz+mapOrigin,actor0)+repel(worldPos.xyz+mapOrigin,actor1)+repel(worldPos.xyz+mapOrigin,actor2)+repel(worldPos.xyz+mapOrigin,actor3);
 worldPos.xz+=shove*color.a;worldPos.y-=length(shove)*color.a*.31;
 }
 float d=length(root.xz-vEyePosition.xz);
 float band=max(2.,min(34.,plantInfo.y*.14));
 float enter=plantInfo.x<0.?1.:smoothstep(plantInfo.x-max(2.,min(34.,plantInfo.x*.14)),plantInfo.x,d);
 float leave=smoothstep(plantInfo.y-band,plantInfo.y,d);
 foliage=vec4(enter,leave,plantInfo.z,leaf);
 `,
    )
    .Fragment_Definitions("varying vec4 foliage;").Fragment_Custom_Diffuse(`
 #define REACH_RELATIVE
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
 if(grain>foliage.x||grain<foliage.y||baseColor.a<.27+.2*grain)discard;
 baseColor.rgb/=max(.32,baseColor.a);
 baseColor.rgb*=season*vec3(foliage.z,.46+.54*foliage.z,.66+.34*foliage.z);
 `).Fragment_Before_Fog(`
 float throughLeaf=pow(max(0.,dot(normalize(vPositionW-vEyePosition.xyz),sunRay.xyz)),4.);
 color.rgb+=vec3(.15,.18,.05)*baseColor.rgb*throughLeaf*sunRay.w*foliage.w;
 `);
  return { m, wind, season, pushers };
}
