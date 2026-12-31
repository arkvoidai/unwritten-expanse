import { bind } from "../materials/library";
import { RawTexture, Scene, Texture, Vector2 } from "@babylonjs/core";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import type { Survey } from "../../sim/height";
export async function stoneAndGrass(
  scene: Scene,
  s: Survey,
  focus: Vector2,
  factor: number,
) {
  const m = new CustomMaterial("limestone", scene);
  bind(m);
  // Terrain-only low-angle occlusion. Pack elevations as two normalized bytes at 8 m.
  const relief = new Uint8Array(512 * 512 * 4);
  for (let z = 0; z < 512; z++)
    for (let x = 0; x < 512; x++) {
      const k = 4 * (x + z * 512),
        v = Math.round(s.data[4 * x + z * 4 * 2048] * 64);
      relief[k] = v >> 8;
      relief[k + 1] = v & 255;
      relief[k + 2] = Math.round(
        s.maps[6 * 2048 * 2048 + 4 * x + z * 4 * 2048],
      );
      relief[k + 3] = scene.metadata.contactRock[k / 4];
    }
  const heights = RawTexture.CreateRGBATexture(
    relief,
    512,
    512,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  scene.metadata.relief = heights;
  m.AddUniform("rangeMap", "sampler2D", heights).AddUniform(
    "ridgeSun",
    "vec3",
    scene.metadata.horizonSun,
  );
  m.AddUniform("hydro", "sampler2D", scene.metadata.hydro).AddUniform(
    "waterClock",
    "vec2",
    scene.metadata.waterClock,
  );

  const map = (d: Uint8Array) =>
    RawTexture.CreateRGBATexture(
      d,
      2048,
      2048,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
  m
    .AddUniform("surveyMap", "sampler2D", map(s.surface))
    .AddUniform("climateMap", "sampler2D", map(s.climate))
    .AddUniform("focusXZ", "vec2", focus)
    .AddAttribute("lodData")
    .Vertex_Definitions("attribute vec2 lodData;")
    .Vertex_Before_PositionUpdated(`
 vec2 separation=abs(position.xz-focusXZ);
 float fade=smoothstep(${(factor + 1).toFixed(2)},${(factor * 2).toFixed(2)},max(separation.x,separation.y)/lodData.y);
 positionUpdated.y=mix(position.y,lodData.x,fade);`).Fragment_Custom_Diffuse(`
 #define REACH_RELATIVE
 vec3 P=vPositionW+mapOrigin;
 vec2 mapUV=(P.xz+2049.)/4096.;
 vec4 field=texture2D(surveyMap,mapUV);
 vec4 climate=texture2D(climateMap,mapUV);
 vec2 hg=(field.xy*255.-128.)/127.;
 vec3 N=normalize(vec3(hg.x,sqrt(max(.001,1.-dot(hg,hg))),hg.y));
 float farMix=smoothstep(18.,110.,length(P.xz-focusXZ));
 float rim=smoothstep(1590.,2030.,max(abs(P.x),abs(P.z)));
 vec3 face=normalize(cross(dFdy(P),dFdx(P)));
 N=normalize(mix(N,face*sign(face.y),rim));
 field.b=mix(field.b,1.-smoothstep(.35,.88,N.y),rim);
 climate.r=mix(climate.r,.52,rim);
 vec2 uv=warpUV(P.xz*.58);
 float patchiness=(.15*sin(P.x*.37+P.z*.51)+.12*sin(P.z*.71+sin(P.x*.45)))*(1.-farMix);
 float bare=smoothstep(.2,.72,field.b+patchiness*.46);
 float talus=smoothstep(.18,.39,climate.a)*(1.-bare)*smoothstep(.39,.65,field.a);
 float track=1.-smoothstep(.65,1.85,abs(P.x-2.*sin(P.z/6.)));
 float dirt=max(track*(1.-smoothstep(20.,90.,abs(P.z+246.))),1.-smoothstep(.02,.34,climate.r+patchiness*.43));
 vec2 reachRM=vec2(.8,0.);
 vec2 cliffUV=carve(warpUV(projectRock(P,N)/3.2),2.,N,viewDirectionW,length(vPositionW-vEyePosition.xyz),.027);
 vec3 rock=hueAt(cliffUV,2.);
 ${
   scene.metadata.library.grade === "high"
     ? `
 vec3 w=pow(abs(N),vec3(5.));w/=max(.001,dot(w,vec3(1.)));
 vec3 tri=hueAt(warpUV(P.xy/3.2),2.)*w.z+hueAt(warpUV(P.zy/3.2),2.)*w.x+hueAt(warpUV(P.xz/3.2),2.)*w.y;
 rock=mix(rock,tri,smoothstep(2.,8.,length(vPositionW)));`
     : ""
 }
 rock=mix(rock,vec3(.625,.618,.58),farMix*.79)*(.92+.13*field.a);
 vec3 meadow=mix(hueAt(uv,0.),hueAt(uv*1.32,1.),dirt);
 meadow=mix(meadow,mix(vec3(.464,.511,.296),vec3(.57,.46,.336),dirt),farMix);
 float wet=smoothstep(.49,.94,climate.r+.16*smoothstep(.52,.86,climate.g));
 rock*=mix(vec3(1.04,1.01,.98),vec3(.66,.69,.73),wet);
 vec3 land=mix(mix(meadow,mix(hueAt(uv*.86,3.),vec3(.525,.51,.47),farMix),talus),rock,bare);
 land*=.94+patchiness*.47-.14*wet;
 float occlusion=0.;
 if(ridgeSun.y>0.&&ridgeSun.y<.65){
 float span=16.;
 for(int tap=0;tap<10;tap++){
 vec2 sampleXZ=(P.xz+ridgeSun.xz*span+2052.)/4096.;
 float ridgeHeight=dot(textureLod(rangeMap,sampleXZ,0.).rg,vec2(1020.,3.984375));
 occlusion=max(occlusion,smoothstep(.01,.13,(ridgeHeight-P.y-3.)/span-ridgeSun.y));
 span*=1.65;
 }
 }
 vec4 reliefTex=texture2D(rangeMap,(P.xz+2052.)/4096.);
 float canopy=reliefTex.b;
 land=mix(land,rock*.87,smoothstep(.08,.98,reliefTex.a+patchiness*.33));
 land*=mix(vec3(1.),vec3(.79,.84,.91),smoothstep(.52,.94,canopy));
 land*=1.-.39*occlusion*smoothstep(.0,.14,ridgeSun.y)*(1.-smoothstep(.42,.65,ridgeSun.y));
 if(max(abs(P.x),abs(P.z))<254.){
 vec4 shore=texture2D(hydro,(P.xz+257.)/512.);
 float sand=hueAt(P.xz*1.34,1.).r;
 land=mix(land,vec3(.265,.248,.202)*(.62+1.15*sand)+.12*rock,shore.a);
 if(waterClock.y>.5&&shore.r>.01&&length(vPositionW-vEyePosition.xyz)<38.){
 vec2 q=P.xz*5.+2.*sin(P.zx*3.+waterClock.x);
 float caustic=pow(max(0.,1.-abs(sin(q.x)+sin(q.y))),7.);
 land+=caustic*.18*exp(-shore.r*4.);
 }
 }
 baseColor.rgb=mix(land,vec3(.85,.87,.89),climate.b*.78);
 float idWS=max(bare,reliefTex.a)>.5?2.:(talus>.5?3.:step(.5,dirt));
 vec2 duv=idWS==2.?cliffUV:uv*(idWS==3.?.86:(idWS==1.?1.32:1.));
 normalW=N;
 finishSurface(baseColor.rgb,normalW,reachRM,duv,idWS,P,.74);
 reachRM.x=max(.28,reachRM.x-.23*wet);`);
  return m;
}
