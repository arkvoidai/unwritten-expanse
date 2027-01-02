import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import { Scene, DynamicTexture, Texture } from "../engine";
import { bind } from "./library";
// Indices sent as the stoneData.x instance attribute.
export const ruinIds = [
  "ashlar",
  "basalt",
  "erased",
  "trace",
  "soot",
  "catchment",
  "root",
] as const;
export function ruinStone(scene: Scene) {
  const trace = new DynamicTexture(
    "Scraped register",
    { width: 512, height: 128 },
    scene,
    true,
  );
  const ctx = trace.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#41433c";
  for (let i = 0; i < 3; i++) {
    const x = 61 + i * 58;
    ctx.beginPath();
    ctx.moveTo(x, 34 + i * 4);
    ctx.bezierCurveTo(x - 42, 116, x + 96, 20, x + 11, 83);
    ctx.lineWidth = 3 + i;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 14, 66);
    ctx.quadraticCurveTo(x + 21, 78, x + 41, 42 + i * 20);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  trace.update(false);
  trace.wrapU = trace.wrapV = Texture.CLAMP_ADDRESSMODE;
  const m = bind(
    new CustomMaterial("Unwritten limestone", scene),
    "varying vec4 patina; varying vec3 stoneLocal;\n",
  );
  // Optional albedo overrides share one padded sampler, allocated only on demand.
  const paths = ruinIds.map((id) => "./assets/ruins/" + id + ".png");
  let overlay = "";
  if (paths.some((file) => __ASSETS__.includes(file))) {
    const atlas = new DynamicTexture(
      "Quarry overrides",
      { width: 1024, height: 512 },
      scene,
      true,
    );
    const paint = atlas.getContext();
    paint.clearRect(0, 0, 1024, 512);
    atlas.update(false);
    paths.forEach((file, i) => {
      if (!__ASSETS__.includes(file)) return;
      const img = new Image();
      img.onload = () => {
        paint.drawImage(img, (i % 4) * 256, Math.floor(i / 4) * 256, 256, 256);
        atlas.update(false);
      };
      img.src = file;
    });
    m.AddUniform("quarry", "sampler2D", atlas);
    overlay = `vec2 address=(vec2(mod(family,4.),floor(family*.25))*256.+3.+250.*fract(uvWS))/vec2(1024.,512.);
 vec4 quarrySample=texture2D(quarry,address);
 stone=mix(stone,quarrySample.rgb,quarrySample.a*(1.-smoothstep(16.,42.,length(vPositionW))));`;
  }
  m
    .AddAttribute("stoneData")
    .AddUniform("scarMask", "sampler2D", trace)
    .Vertex_Definitions(
      "attribute vec4 stoneData; varying vec4 patina; varying vec3 stoneLocal;",
    )
    .Vertex_MainBegin("patina=stoneData;stoneLocal=position;")
    .Vertex_Before_PositionUpdated(`
 // Vary the fracture path per block while the bearing faces stay flat.
 if(abs(position.y)<.21 && stoneData.x!=2. && stoneData.x!=3.){
 positionUpdated.y+=.13*sin(dot(position.xz,vec2(4.,8.))+stoneData.z*31.);
 positionUpdated.xz*=1.-.016*stoneData.w*sin(stoneData.z*51.+position.x*6.);
 }
 `).Fragment_Custom_Diffuse(`
 #define REACH_RELATIVE
 vec2 reachRM=vec2(.8,0.);
 vec3 posWS=vPositionW+mapOrigin;
 // Quantise interpolated material IDs to avoid bright limestone flecks in basalt.
 float family=floor(patina.x+.5);
 float surface=family>5.5?4.:2.;
 vec2 face=projectRock(posWS,normalW);
 vec2 uvWS=warpUV(face/2.65+patina.z);
 vec3 limestone=hueAt(uvWS,surface);
 float age=patina.w;
 float freckles=noiseWS(face*3.7)+.23*noiseWS(face*23.);
 float runoff=noiseWS(vec2(dot(posWS.xz,vec2(2.4,2.9)),posWS.y*.39));
 float shade=clamp(.53+.21*normalW.z+.31*max(normalW.y,0.)-.11*normalW.x,0.,1.);
 vec3 localStone=abs(stoneLocal);
 float joint=smoothstep(.415,.504,max(min(localStone.x,localStone.y),min(max(localStone.x,localStone.y),localStone.z)));
 vec3 stone=mix(limestone,vec3(.72,.705,.63),.33);
 if(family==1.)stone*=vec3(.53,.57,.61);
 if(family==4.)stone*=.32+.5*freckles;
 if(family==6.)stone=limestone*.54;
 ${overlay}
 if(family==2.||family==3.){
 vec2 panel=stoneLocal.xy+.5;
 float score=smoothstep(.79,.97,noiseWS(face*vec2(11.,123.)));
 stone=mix(stone,vec3(.69,.68,.615)-.19*score,.85);
 if(family==3.&&stoneLocal.z<-.49)stone*=texture2D(scarMask,panel).rgb;
 }
 float bloom=smoothstep(.84,1.23,freckles+.36*age*shade+.18*joint);
 stone=mix(stone,vec3(.47,.51,.36)*(.71+.38*freckles),bloom*.62);
 float moss=smoothstep(.79,1.15,freckles*.64+age*shade*.65+joint*.38+.23*runoff);
 stone=mix(stone,vec3(.134,.177,.076)*(.48+.83*freckles),moss);
 float cavity=1.-.26*joint-.17*smoothstep(.51,.91,runoff);
 baseColor.rgb=stone*cavity*patina.y;
 finishSurface(baseColor.rgb,normalW,reachRM,uvWS,surface,posWS,.92);
 if(family==5.&&normalW.y>.85){
 float pool=smoothstep(.17,.59,wetFlow.y)*smoothstep(.27,.54,freckles);
 baseColor.rgb=mix(baseColor.rgb,vec3(.23,.27,.29),.72*pool);
 reachRM.x=mix(reachRM.x,.12,pool);
 }
 `);
  return m;
}
