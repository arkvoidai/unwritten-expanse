import {
  Scene,
  Mesh,
  MeshBuilder,
  Matrix,
  StandardMaterial,
  Color3,
  DynamicTexture,
  Quaternion,
  Vector3,
  ShadowGenerator,
} from "@babylonjs/core";
import { Heightfield, random, spawn, noise } from "../../sim/height";
import { Space } from "../../sim/space";
export function forest(scene: Scene, h: Heightfield, shadow: ShadowGenerator) {
  const r = random(76),
    trunks = new Space();
  function material(color: string) {
    const m = new StandardMaterial(color, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = Color3.Black();
    return m;
  }
  const bark = material("#544538");
  const trees = Array.from({ length: 3 }, (_, v) => {
    const tex = new DynamicTexture(
      "fir",
      { width: 256, height: 512 },
      scene,
      true,
    );
    const c = tex.getContext();
    function stroke(x: number, y: number, u: number, w: number, size: number) {
      c.lineWidth = size;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, w);
      c.stroke();
    }
    for (let i = 0; i < 110; i++) {
      const y = 445 - i * 3.98,
        width = (0.38 + r() * 0.62) * (y / 4 + 4) * (i % 2 ? 1 : -1);
      c.strokeStyle = ["#485839", "#243e33", "#384f39", "#617046", "#435342"][
        Math.floor(r() * 5)
      ];
      const drop = 12 + r() * 38 + v * 6;
      stroke(128, y, 128 + width, y + drop, 3);
      for (let k = 0; k < 50; k++) {
        const t = r(),
          x = 128 + t * width,
          b = y + t * drop;
        stroke(
          x,
          b,
          x + (r() - 0.38) * width * 0.35,
          b - 12 + r() * 39,
          1 + r() * 3,
        );
      }
    }
    tex.hasAlpha = true;
    tex.update();
    const m = material(["#cccebf", "#a6b8bd", "#d9d3bd"][v]);
    m.diffuseTexture = tex;
    m.backFaceCulling = false;
    m.useAlphaFromDiffuseTexture = true;
    m.transparencyMode = 1;
    m.alphaCutOff = 0.39;
    const cards = Array.from({ length: 3 }, (_, i) => {
      const a = MeshBuilder.CreatePlane(
        "branch",
        { width: 5.6 + v * 0.81, height: 11 },
        scene,
      );
      a.rotation.y = (i * Math.PI) / 3;
      a.position.y = 6.7;
      a.material = m;
      return a;
    });
    const pine = Mesh.MergeMeshes(cards, true, false, undefined, false, false)!;
    pine.material = m;
    pine.receiveShadows = true;
    return pine;
  });
  const trunk = MeshBuilder.CreateCylinder(
    "bark",
    {
      diameterTop: 0.09,
      diameterBottom: 0.52,
      height: 10,
      tessellation: 4,
      cap: 0,
    },
    scene,
  );
  trunk.bakeTransformIntoVertices(Matrix.Translation(0, 4, 0));
  trunk.material = bark;
  trunk.receiveShadows = true;
  const rock = MeshBuilder.CreateIcoSphere(
    "karst",
    { subdivisions: 1, flat: true },
    scene,
  );
  rock.material = material("#938e82");
  rock.receiveShadows = true;
  const batches: number[][] = [[], [], [], [], []];
  for (let i = 0; i < 52000; i++) {
    const x = (r() - 0.5) * (i < 19400 ? 1024 : 4096),
      z = (r() - 0.5) * (i < 19400 ? 1024 : 4096),
      y = h.at(x, z),
      d = Math.hypot(x, z - spawn);
    if (d < 10 || (Math.abs(x) < 13 && z > spawn && z < spawn + 55)) continue;
    const stone = i % 17 === 0;
    if (stone && d > 220) continue;
    if (
      !stone &&
      (h.normal(x, z)[1] < 0.68 ||
        h.forest(x, z) < 0.27 ||
        h.moisture(x, z) < 0.09 ||
        noise(x / 61, z / 53) < -0.54 ||
        (d < 30 && x > 0))
    )
      continue;
    const size = stone ? 0.25 + r() ** 4 * 3 : 0.44 + r() * 1.04;
    const mat = Matrix.Compose(
      new Vector3(size, size * (0.73 + r() * 0.55), size),
      Quaternion.RotationYawPitchRoll(r() * 6, stone ? r() : 0, 0),
      new Vector3(x, y - 0.16, z),
    ).asArray();
    if (stone) {
      batches[4].push(...mat);
      trunks.addCollider({
        kind: "cylinder",
        x,
        z,
        bottom: y - size,
        top: y + size * 0.78 - 0.16,
        radius: size * 0.73,
      });
    } else {
      batches[i % 3].push(...mat);
      batches[3].push(...mat);
      trunks.addCollider({
        kind: "cylinder",
        x,
        z,
        bottom: y - size,
        top: y + 9 * size,
        radius: 0.25 * size,
      });
    }
  }
  const sources = [...trees, trunk, rock];
  // Keep one draw per species and refill existing instance buffers at cell crossings.
  const original = batches.map((b) => new Float32Array(b));
  const visible = original.map((m) => m.slice());
  sources.forEach((mesh, i) => {
    mesh.thinInstanceSetBuffer("matrix", visible[i], 16, false);
    mesh.alwaysSelectAsActiveMesh = true;
    shadow.addShadowCaster(mesh);
  });
  let lastX = Infinity,
    lastZ = Infinity;
  scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera!;
    const x = Math.round(camera.position.x / 96) * 96,
      z = Math.round(camera.position.z / 96) * 96;
    if (x === lastX && z === lastZ) return;
    lastX = x;
    lastZ = z;
    for (let i = 0; i < sources.length; i++) {
      const data = original[i],
        target = visible[i],
        radius = i === 3 ? 520 : 1580;
      let offset = 0;
      for (let j = 0; j < data.length; j += 16) {
        if ((data[j + 12] - x) ** 2 + (data[j + 14] - z) ** 2 > radius * radius)
          continue;
        for (let k = 0; k < 16; k++) target[offset++] = data[j + k];
      }
      sources[i].setEnabled(offset > 0);
      sources[i].thinInstanceCount = offset / 16;
      sources[i].thinInstanceBufferUpdated("matrix");
    }
  });
  // Tilt only the card tops in local space.
  trees.forEach((mesh, i) => {
    const p = mesh.getVerticesData("position")!;
    mesh.setVerticesData("position", p, true);
    scene.onBeforeRenderObservable.add(() => {
      for (let j = 0; j < p.length; j += 3)
        if (p[j + 1] > 10)
          p[j] =
            mesh.metadata[j] + Math.sin(performance.now() * 0.0013 + i) * 0.13;
      mesh.updateVerticesData("position", p);
    });
    mesh.metadata = p.slice();
  });
  return trunks;
}
