import { slicer } from "../slice";
import { Color3, RawTexture, Scene, Texture, Vector2 } from "@babylonjs/core";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import { noise, random, Survey } from "../../sim/height";
const layers = ["grass", "dirt", "rock", "scree"];
const colors = [
  [123, 137, 78],
  [151, 122, 89],
  [171, 169, 159],
  [139, 135, 124],
];
async function imagePixels(name: string, kind: string, n: number) {
  const file = __ASSETS__.find(
    (f) =>
      f.includes("/" + name + "_" + kind + ".") ||
      (kind === "albedo" && f.includes("/" + name + ".")),
  );
  if (!file) return;
  const image = new Image();
  image.src = file;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, n, n);
  return ctx.getImageData(0, 0, n, n).data;
}
async function atlas(scene: Scene) {
  const n = __ASSETS__.some(
    (f) => f.includes("/terrain/") && !f.endsWith(".gitkeep"),
  )
    ? matchMedia("(pointer:coarse)").matches
      ? 1024
      : 2048
    : 256;
  const colour = new Uint8ClampedArray(16 * n * n),
    detail = new Uint8ClampedArray(colour.length),
    rng = random(98);
  const pause = slicer();
  for (let j = 0; j < 4; j++) {
    const [a, b, o] = await Promise.all(
      ["albedo", "normal", "orm"].map((k) =>
        imagePixels(layers[j], k, n).catch(() => undefined),
      ),
    );
    for (let y = 0; y < n; y++) {
      if (!(y % 32)) await pause();
      for (let x = 0; x < n; x++) {
        const k = 4 * (x + n * y),
          i = 4 * (x + (j % 2) * n + (y + (j >> 1) * n) * 2 * n);
        const grain =
          0.75 +
          0.46 * rng() +
          0.13 * noise(x / 6, y / 6) +
          0.08 * noise(x / 28, y / 31);
        for (let c = 0; c < 3; c++)
          colour[i + c] =
            (a?.[k + c] ?? colors[j][c] * grain) * ((o?.[k] ?? 255) / 255);
        colour[i + 3] = 255;
        detail[i] = b?.[k] ?? 85 + rng() * 85;
        detail[i + 1] = b?.[k + 1] ?? 85 + rng() * 85;
        detail[i + 2] = b?.[k + 2] ?? 248;
        detail[i + 3] = 255;
      }
    }
  }
  return [colour, detail].map((d) =>
    RawTexture.CreateRGBATexture(
      new Uint8Array(d.buffer),
      n * 2,
      n * 2,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    ),
  );
}
export async function stoneAndGrass(
  scene: Scene,
  s: Survey,
  focus: Vector2,
  factor: number,
) {
  const m = new CustomMaterial("limestone", scene);
  m.specularColor = Color3.Black();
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
  const [albedo, detail] = await atlas(scene);
  scene.metadata.groundAtlas = albedo;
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
    .AddUniform("mapOrigin", "vec3", scene.activeCamera!.position)
    .AddUniform("surveyMap", "sampler2D", map(s.surface))
    .AddUniform("climateMap", "sampler2D", map(s.climate))
    .AddUniform("groundTiles", "sampler2D", albedo)
    .AddUniform("microTiles", "sampler2D", detail)
    .AddUniform("focusXZ", "vec2", focus)
    .AddAttribute("lodData")
    .Vertex_Definitions("attribute vec2 lodData;")
    .Vertex_Before_PositionUpdated(`
 vec2 separation=abs(position.xz-focusXZ);
 float fade=smoothstep(${(factor + 1).toFixed(2)},${(factor * 2).toFixed(2)},max(separation.x,separation.y)/lodData.y);
 positionUpdated.y=mix(position.y,lodData.x,fade);`).Fragment_Definitions(`
 vec3 tileAt(vec2 uv,vec2 cell){
 return textureGrad(groundTiles,(cell+.007+.986*fract(uv))*.5,dFdx(uv)*.493,dFdy(uv)*.493).rgb;
 }`).Fragment_Custom_Diffuse(`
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
 vec3 weights=pow(abs(N),vec3(4.));weights/=dot(weights,vec3(1.));
 vec2 uv=P.xz*.58;
 vec3 macroTint=tileAt(P.xz*.012,vec2(0.));
 float patchiness=(macroTint.g-.5)*(1.-smoothstep(80.,280.,length(P.xz-focusXZ)));
 float bare=smoothstep(.2,.72,field.b+patchiness*.46);
 float talus=smoothstep(.18,.39,climate.a)*(1.-bare)*smoothstep(.39,.65,field.a);
 float track=1.-smoothstep(.65,1.85,abs(P.x-2.*sin(P.z/6.)));
 float dirt=max(track*(1.-smoothstep(20.,90.,abs(P.z+246.))),1.-smoothstep(.02,.34,climate.r+patchiness*.43));
 vec3 meadow=mix(tileAt(uv,vec2(0.)),tileAt(uv*.71,vec2(1.,0.)),dirt);
 vec3 rock=weights.x*tileAt(P.zy*.19,vec2(0.,1.))+weights.z*tileAt(P.xy*.19,vec2(0.,1.))+weights.y*tileAt(uv*.41,vec2(0.,1.));
 vec3 bands=weights.x*tileAt(P.zy*.011,vec2(0.,1.))+weights.z*tileAt(P.xy*.011,vec2(0.,1.))+weights.y*tileAt(P.xz*.011,vec2(0.,1.));
 rock=mix(rock,bands*.56+vec3(.28,.28,.27),farMix);
 rock*=.92+.13*field.a+.08*macroTint.r;
 meadow=mix(meadow,mix(vec3(.464,.511,.296),vec3(.57,.46,.336),dirt),farMix);
 float wet=smoothstep(.49,.94,climate.r+.16*smoothstep(.52,.86,climate.g));
 rock*=mix(vec3(1.04,1.01,.98),vec3(.66,.69,.73),wet);
 vec3 land=mix(mix(meadow,mix(tileAt(uv*.46,vec2(1.)),vec3(.525,.51,.47),farMix),talus),rock,bare);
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
 float sand=tileAt(P.xz*1.34,vec2(1.,0.)).r;
 land=mix(land,vec3(.265,.248,.202)*(.62+1.15*sand)+.12*rock,shore.a);
 if(waterClock.y>.5&&shore.r>.01&&length(vPositionW-vEyePosition.xyz)<38.){
 vec2 q=P.xz*5.+2.*sin(P.zx*3.+waterClock.x);
 float caustic=pow(max(0.,1.-abs(sin(q.x)+sin(q.y))),7.);
 land+=caustic*.18*exp(-shore.r*4.);
 }
 }
 baseColor.rgb=mix(land,vec3(.85,.87,.89),climate.b*.78);
 vec2 duv=mix(uv,vec2(P.x+P.z,P.y)*.32,step(.5,bare));
 vec2 quadrant=vec2(step(.5,max(dirt,talus)),step(.5,max(bare,talus)));
 vec2 micro=textureGrad(microTiles,(quadrant+.01+.98*fract(duv))*.5,dFdx(duv)*.49,dFdy(duv)*.49).rg-.5;
 normalW=normalize(N+vec3(micro.x,0.,micro.y)*.78*(1.-farMix));`);
  return m;
}
