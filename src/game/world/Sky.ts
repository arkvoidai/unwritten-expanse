import {
  Scene,
  MeshBuilder,
  ShaderMaterial,
  Vector3,
  Color3,
  HemisphericLight,
  DirectionalLight,
  ShadowGenerator,
  StandardMaterial,
  RawTexture,
  Texture,
} from "@babylonjs/core";
import { noise, clamp } from "../../sim/height";
export function dawn(scene: Scene) {
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.765, 0.816, 0.88);
  scene.fogDensity = 0.00096;
  const ambient = new HemisphericLight("sky", Vector3.Up(), scene);
  ambient.diffuse = new Color3(0.81, 0.88, 1);
  ambient.intensity = 0.82;
  ambient.groundColor = new Color3(0.42, 0.43, 0.45);
  const sun = new DirectionalLight(
    "east",
    new Vector3(0.42, -0.27, -0.89).normalize(),
    scene,
  );
  sun.diffuse = new Color3(1, 0.82, 0.61);
  sun.intensity = 1.75;
  sun.shadowFrustumSize = 192;
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 450;
  const shadow = new ShadowGenerator(1024, sun);
  shadow.usePercentageCloserFiltering = true;
  shadow.bias = 0.0002;
  shadow.normalBias = 0.035;
  const sky = MeshBuilder.CreateSphere(
    "sky",
    { diameter: 12500, segments: 24 },
    scene,
  );
  sky.infiniteDistance = true;
  sky.isPickable = false;
  const m = new ShaderMaterial(
    "light",
    scene,
    {
      vertexSource: `precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 ray;
 void main(){ray=position;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;varying vec3 ray;
 void main(){vec3 d=normalize(ray);float h=max(0.,d.y);
 float r=distance(d,normalize(vec3(-.26,.222,1.)));
 vec3 col=mix(vec3(.96,.882,.81),vec3(.31,.52,.73),1.-exp(-h*3.1));
 col+=vec3(.27,.16,.062)*exp(-r*3.)+vec3(.34,.26,.12)*exp(-r*13.);
 col+=vec3(.5,.6,.48)*(1.-smoothstep(.022,.024,r));gl_FragColor=vec4(col,1.);}`,
    },
    { attributes: ["position"], uniforms: ["worldViewProjection"] },
  );
  m.backFaceCulling = false;
  m.disableDepthWrite = true;
  sky.material = m;
  const rgba = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 65536; i++) {
    const x = i % 256,
      z = i >> 8;
    rgba.set(
      [
        255,
        255,
        255,
        clamp(
          0.5 +
            0.33 * noise(x / 23, z / 13) +
            0.18 * noise(x / 9, z / 6) +
            0.075 * noise(x / 3, z / 2),
        ) * 255,
      ],
      4 * i,
    );
  }
  const clouds = RawTexture.CreateRGBATexture(
    rgba,
    256,
    256,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  clouds.hasAlpha = true;
  for (let i = 0; i < 15; i++) {
    const sheet = MeshBuilder.CreateGround(
      "vapour",
      { width: 4100, height: 4100 },
      scene,
    );
    sheet.position.y = 53 + i * 2.3;
    sheet.position.x = i * 6;
    const fog = new StandardMaterial("mist", scene);
    fog.disableLighting = true;
    fog.emissiveColor = new Color3(0.97, 0.963, 0.943);
    fog.opacityTexture = clouds;
    fog.alpha = 0.22 - i * 0.012;
    fog.backFaceCulling = false;
    sheet.material = fog;
  }
  return { sun, shadow };
}
