import { Cards, wayside } from "../materials/Wayside";
import { material, surfaceURL } from "../materials/library";
import { slicer } from "../slice";
import {
  Color3,
  AbstractMesh,
  LoadAssetContainerAsync,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  Texture,
  VertexData,
} from "../engine";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import { Heightfield, random, clamp } from "../../sim/height";
import { Grove, tile, stride } from "../../sim/ecology";
import { cellId } from "../../sim/reach";
import { Space, type Solid } from "../../sim/space";

type Mark = {
  name: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  arch?: boolean;
  boxes: number[][];
  lod: [number, number][];
};
function readMesh(
  buf: ArrayBuffer,
  at: number,
  count: number,
  length: number,
  wet: number,
) {
  const a = new Int16Array(buf, at, count * 7);
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    colors = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 3; j++) {
      positions[i * 3 + j] = a[i * 7 + j] / 5800;
      normals[i * 3 + j] = a[i * 7 + j + 3] / 32000;
    }
    const occ = a[i * 7 + 6] / 32000;
    colors[4 * i] = colors[4 * i + 2] = occ;
    colors[4 * i + 1] = occ + wet * 0.26;
    colors[4 * i + 3] = 1;
  }
  const indices = new Uint16Array(buf, at + a.byteLength, length);
  return { positions, normals, colors, indices };
}
function cards(scene: Scene) {
  const m = new CustomMaterial("Octahedral limestone", scene);
  const t = new Texture(
    surfaceURL("views.png"),
    scene,
    false,
    false,
  );
  t.hasAlpha = true;
  m.diffuseTexture = t;
  m.transparencyMode = Material.MATERIAL_ALPHATEST;
  m.specularColor = Color3.Black();
  m.backFaceCulling = false;
  m
    .AddUniform("weatherWS", "vec2", scene.metadata.library.weather).AddUniform("wetFlow","vec4",scene.metadata.library.wetFlow)
    .AddUniform("mapOrigin", "vec3", scene.activeCamera!.position)
    .Fragment_Custom_Diffuse(`
 #define REACH_RELATIVE
 if(baseColor.a<.74)discard;
 normalW=normalize(baseColor.rgb*2.-1.);
 baseColor.rgb=mix(vec3(.53,.52,.5),vec3(.295,.341,.224),smoothstep(.42,.95,normalW.y))*baseColor.a;
 baseColor.rgb=mix(baseColor.rgb*(1.-weatherWS.x*.22),vec3(.85),weatherWS.y*smoothstep(wetFlow.x-60.,wetFlow.x+75.,vPositionW.y+mapOrigin.y)*max(0.,normalW.y));`);
  return m;
}
export async function karst(
  scene: Scene,
  h: Heightfield,
  data: Uint8Array,
  grove: Grove,
  shadow: ShadowGenerator,
  phone: boolean,
) {
  const length = new DataView(data.buffer).getUint32(0, true);
  const marks: Mark[] = JSON.parse(
    new TextDecoder().decode(data.subarray(4, 4 + length)),
  );
  let at = 4 + length + (length % 2);
  const r = random(215),
    space = new Space(),
    contact = new Uint8Array(512 * 512);
  scene.metadata.contactRock = contact;
  scene.metadata.rockSpace = space;
  const handles: Solid[] = [];
  const vines = wayside(scene, h, handles, shadow);
  const proxies = new Map<number, Solid[]>([[cellId(-6, -240), handles]]);
  const stone = material(scene, "limestone", true),
    distant = cards(scene);
  const ledges = Array.from({ length: 1024 }, () => [] as number[]);
  function plant(x: number, y: number, z: number, k: number, s: number) {
    ledges[tile(x, z)].push(
      x,
      y,
      z,
      s,
      r() * 6.28,
      k,
      Math.floor(r() * 3),
      0.8 + r() * 0.2,
      0.95,
      k === 4 ? 0.16 : r() * 0.15,
    );
  }
  const heroes = marks.filter((m) => m.radius);
  const objects: {
    x: number;
    y: number;
    z: number;
    levels: AbstractMesh[];
    id: number;
    radius: number;
    rise: number;
    choice: number;
    view: number;
  }[] = [];
  // Keep full-resolution ledge samples on CPU, but upload unique high
  // detail buffers only when approaching their existing LOD boundary.
  const pending = new Map<AbstractMesh, VertexData>();
  const pause = slicer();
  const rock = scene.metadata.device.config.rock;
  for (const [id, mark] of marks.entries()) {
    await pause();
    const small = !mark.radius;
    const meshes: Mesh[] = [];
    const file = __ASSETS__.find((f) =>
      f.endsWith("/rocks/" + mark.name + ".glb"),
    );
    let custom: Mesh | undefined;
    if (file) {
      await import("@babylonjs/loaders/glTF");
      const asset = await LoadAssetContainerAsync(file, scene);
      custom = asset.meshes.find(
        (m) => m instanceof Mesh && m.getTotalVertices() > 0,
      ) as Mesh | undefined;
    }
    for (const [count, len] of mark.lod) {
      const level = meshes.length,
        mesh = new Mesh(mark.name + "-" + level, scene);
      const g = readMesh(
        data.buffer as ArrayBuffer,
        at,
        count,
        len,
        small ? 0.35 : h.moisture(mark.x, mark.z),
      );
      at += count * 14 + len * 2;
      const v =
        custom && !level
          ? VertexData.ExtractFromMesh(custom)
          : Object.assign(new VertexData(), g);
      if (!small && !custom && level === 0) pending.set(mesh, v);
      else v.applyToMesh(mesh);
      mesh.material = stone;
      mesh.hasVertexAlpha = false;
      mesh.receiveShadows = true;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      meshes.push(mesh);
      if (!small && !level) {
        const creepers = new Cards();
        if (!custom)
          for (let j = 0; j < g.positions.length; j += 15) {
            const ny = g.normals[j + 1],
              nx = g.normals[j],
              nz = g.normals[j + 2];
            if (Math.abs(ny) > 0.23 || nz < -0.14) continue;
            const x = mark.x + g.positions[j] * mark.radius,
              z = mark.z + g.positions[j + 2] * mark.radius;
            const y =
              h.at(mark.x, mark.z) + (g.positions[j + 1] * mark.height) / 4.55;
            if (
              y < h.at(x, z) + 2 ||
              y > 440 ||
              h.moisture(x, z) + nz * 0.14 < 0.5
            )
              continue;
            creepers.add(
              x + nx * 0.08,
              y,
              z + nz * 0.08,
              nx,
              nz,
              0.65,
              -(1 + 0.7 * nz),
              3,
            );
          }
        creepers.mount(scene, vines, "Rain vines");
        // Sample upward-facing ledges and cap growth. Embed roots below the mesh.
        const taken: number[] = [];
        for (let a = 0; a < 1300 && taken.length < 90; a++) {
          const j = Math.floor(r() * count) * 3;
          if (g.normals[j + 1] < 0.63) continue;
          const x = mark.x + g.positions[j] * mark.radius,
            z = mark.z + g.positions[j + 2] * mark.radius,
            y =
              h.at(mark.x, mark.z) + (g.positions[j + 1] * mark.height) / 4.55;
          if (y < h.at(x, z) + 3 || y > 590) continue;
          let ok = true;
          for (let k = 0; k < taken.length; k += 3)
            if (
              Math.hypot(x - taken[k], y - taken[k + 1], z - taken[k + 2]) < 5
            )
              ok = false;
          if (!ok) continue;
          taken.push(x, y, z);
          const pine = r() < 0.62;
          plant(
            x,
            y - (pine ? 2.5 : 0.2),
            z,
            pine ? 4 : 6,
            pine ? 1 + r() * 0.85 : 1.9,
          );
        }
      }
    }
    for (let copy = 0; copy < (small ? 4 : 1); copy++) {
      let { x, z, radius } = mark,
        rise = mark.height / 4.55;
      if (small) {
        const root = heroes[(id + copy * 3) % heroes.length];
        for (let j = 0; j < 100; j++) {
          const a = r() * 6.28,
            d = root.radius * (0.91 + r() * 0.74);
          x = copy < 3 ? root.x + Math.cos(a) * d : (r() - 0.5) * 3210;
          z = copy < 3 ? root.z + Math.sin(a) * d : (r() - 0.5) * 3210;
          if (
            h.mask(5, x, z) > 0.11 &&
            h.slope(x, z) < 1.1 &&
            h.water!.bankDistance(x, z) > 28
          )
            break;
        }
        if (h.water!.bankDistance(x, z) < 24 || Math.hypot(x, z + 246) < 50)
          continue;
        radius = 4 + r() * 10;
        rise = radius * (0.8 + r() * 1.2);
      }
      const y = h.at(x, z) - (small ? 0.21 * rise : 0);
      const levels: AbstractMesh[] = copy
        ? meshes.map((m) => m.createInstance(mark.name + "-" + copy))
        : meshes.slice();
      for (const m of levels) {
        m.position.set(x, y, z);
        m.scaling.set(radius, rise, radius);
        m.setEnabled(false);
      }
      for (const m of levels.slice(0, 2)) shadow.addShadowCaster(m);
      if (!small) {
        const plane = MeshBuilder.CreatePlane(
          mark.name + " view",
          { size: 1 },
          scene,
        );
        plane.material = distant;
        plane.position.set(x, y, z);
        plane.setEnabled(false);
        levels.push(plane);
      }
      objects.push({ x, y, z, levels, id, radius, rise, choice: -1, view: -1 });
      for (const [a, b, c, d, e, f] of mark.boxes) {
        const id = cellId(x, z);
        const list = proxies.get(id) ?? [];
        proxies.set(id, list);
        list.push({
          kind: "box",
          x: x + (a + b) * radius * 0.5,
          z: z + (e + f) * radius * 0.5,
          halfX: (b - a) * radius * 0.5 + 0.01,
          halfZ: (f - e) * radius * 0.5 + 0.01,
          bottom: y + c * rise - 0.01,
          top: y + d * rise + 0.01,
        });
      }
      const size = radius * 1.55;
      for (let u = Math.floor((x - size) / 8); u <= (x + size) / 8; u++)
        for (let v = Math.floor((z - size) / 8); v <= (z + size) / 8; v++) {
          const k = u + 256 + (v + 256) * 512;
          contact[k] = Math.max(
            contact[k],
            255 *
              clamp(
                ((size - Math.hypot(x - u * 8, z - v * 8)) / radius) * 1.45,
              ),
          );
        }
      for (let j = 0; j < (small ? 9 : 80); j++) {
        const a = r() * 6.28,
          d = radius * (0.78 + r() * 0.75);
        const X = x + Math.sin(a) * d,
          Z = z + Math.cos(a) * d;
        if (h.water!.bankDistance(X, Z) > 4)
          plant(X, h.at(X, Z), Z, 11, 0.26 + 1.95 * r() ** 3);
      }
    }
  }
  const plants = new Float32Array(
      grove.plants.length + ledges.reduce((s, a) => s + a.length, 0),
    ),
    offsets = new Uint32Array(1025);
  let cursor = 0;
  ledges.forEach((extra, t) => {
    offsets[t] = cursor / stride;
    const original = grove.plants.subarray(
      grove.offsets[t] * stride,
      grove.offsets[t + 1] * stride,
    );
    plants.set(original, cursor);
    cursor += original.length;
    plants.set(extra, cursor);
    cursor += extra.length;
  });
  offsets[1024] = cursor / stride;
  function refresh() {
    const eye = scene.activeCamera!.position;
    for (const o of objects) {
      const { x, y, z, levels, id, radius, rise } = o;
      const dx = eye.x - x,
        dz = eye.z - z,
        dy = eye.y - y - 2 * rise;
      const distance = Math.hypot(dx, dz);
      const d = Math.max(0, distance - radius * 0.7);
      const small = levels.length === 3;
      const level = small
        ? d < 70
          ? 0
          : d < 178
            ? 1
            : d < 540
              ? 2
              : 3
        : d < rock[0]
          ? 0
          : d < rock[1]
            ? 1
            : distance < rock[2]
              ? 2
              : 3;
      if (!small && d < rock[0] + 50) {
        const detail = levels[0] as Mesh,
          geometry = pending.get(detail);
        if (geometry) {
          geometry.applyToMesh(detail);
          detail.hasVertexAlpha = false;
          pending.delete(detail);
        }
      }
      if (o.choice !== level) {
        levels[o.choice]?.setEnabled(false);
        levels[level]?.setEnabled(true);
        o.choice = level;
      }
      if (level !== 3 || small) continue;
      const plane = levels[3] as Mesh,
        yaw = Math.atan2(dx, dz),
        a = (Math.round((yaw * 4) / Math.PI) * Math.PI) / 4;
      const top = dy > distance * 1.4,
        i = top ? 0 : Math.round(Math.sin(a)),
        j = top ? 0 : Math.round(Math.cos(a));
      plane.rotation.set(top ? -Math.PI / 2 : 0, top ? 0 : yaw, 0);
      plane.scaling.set(
        (radius * 96) / 21,
        ((top ? radius : rise) * 192) / 17,
        1,
      );
      const view = i + 3 * j;
      if (view !== o.view) {
        o.view = view;
        const u = ((id % 4) * 3 + i + 1) / 12,
          w = 1 / 12,
          v =
            (Math.floor(id / 4) * 3 + j + 1) /
            (3 * Math.ceil(heroes.length / 4)),
          q = 1 / (3 * Math.ceil(heroes.length / 4));
        plane.setVerticesData("uv", [u, v, u + w, v, u + w, v + q, u, v + q]);
      }
    }
  }
  scene.onBeforeRenderObservable.add(() => {
    if (!scene.metadata.scheduled) refresh();
  });
  return { refresh, proxies, objects, space, grove: { plants, offsets } };
}
