import { slicer } from "../slice";
import {
  Scene,
  MeshBuilder,
  Matrix,
  Color3,
  StandardMaterial,
  ShadowGenerator,
  CascadedShadowGenerator,
  Vector3,
} from "@babylonjs/core";
import { Heightfield, spawn } from "../../sim/height";
import { Grove, species, stride, lod } from "../../sim/ecology";
import { tree } from "../../sim/botany";
import { AtmosphereState } from "./atmosphere/AtmosphereState";
import { Batch, meshFrom, replacements } from "./vegetation/Batch";
import { leaves } from "./vegetation/Leaves";
import { cover } from "./vegetation/Cover";
import { Ring } from "./vegetation/Ring";
import { Trunks } from "./vegetation/Trunks";

export async function forest(
  scene: Scene,
  h: Heightfield,
  data: Grove,
  shadow: ShadowGenerator,
  state: AtmosphereState,
  phone: boolean,
) {
  const { plants: p, offsets: o } = data,
    assets = await replacements(scene),
    foliage = await leaves(scene, state);
  const solids = new Trunks(data);
  if (scene.metadata.rockSpace) solids.space = scene.metadata.rockSpace;
  const { config: q, adapt } = scene.metadata.device;
  const multiplier = q.density;
  const pause = slicer();
  const radii = q.radii;
  const detailed: Batch[] = [],
    distant: Batch[] = [],
    ground: Batch[] = [],
    blades: Batch[] = [];
  let layer = 0;
  shadow.getShadowMap()?.onBeforeRenderObservable.add((i) => (layer = i));
  shadow.customAllowRendering = (sub) =>
    !sub.getMesh().metadata?.proxy ||
    !(shadow instanceof CascadedShadowGenerator) ||
    layer < shadow.numCascades - 1;
  for (let k = 0; k < 5; k++)
    for (let l = 0; l <= 4; l++)
      for (let v = 0; v < 3; v++) {
        await pause();
        const name = species[k] + "_" + v + "_LOD" + l;
        const mesh = meshFrom(
          scene,
          name,
          tree(k, v, l),
          foliage.m,
          assets.get(name),
        );
        const b = new Batch(
          mesh,
          [12, 40, 165, 1600, 3400][l] * Math.ceil(multiplier),
          k,
        );
        if (l === 1) {
          mesh.metadata = { proxy: true };
          shadow.addShadowCaster(mesh);
        }
        if (l === 3) distant.push(b);
        else detailed.push(b);
      }
  for (let k = 5; k <= 12; k++) {
    if (k < 10)
      ground.push(
        new Batch(
          meshFrom(scene, species[k], cover(k), foliage.m),
          200 * multiplier,
          k,
        ),
      );
    else if (k === 12)
      for (let i = 0; i < 3; i++)
        blades.push(
          new Batch(
            meshFrom(scene, "grass" + i, cover(k, i), foliage.m),
            [1200, 3000, 6100][i] * multiplier,
            k,
          ),
        );
    else {
      const log = k === 10,
        mesh = log
          ? MeshBuilder.CreateCylinder(
              "bark",
              {
                diameterTop: 0.32,
                diameterBottom: 0.52,
                height: 10,
                tessellation: 9,
              },
              scene,
            )
          : MeshBuilder.CreateIcoSphere(
              "karst",
              { subdivisions: 1, flat: true },
              scene,
            );
      if (log) mesh.bakeTransformIntoVertices(Matrix.Translation(0, 4, 0));
      const mat = new StandardMaterial(species[k], scene);
      mat.diffuseColor = Color3.FromHexString(log ? "#67513a" : "#938e82");
      mat.specularColor = Color3.Black();
      mesh.material = mat;
      shadow.addShadowCaster(mesh);
      ground.push(new Batch(mesh, 260, k));
    }
  }
  const near = detailed.concat(ground),
    ring = new Ring(h, blades, q.grass);
  const stats = {
    cpu: 0,
    peak: 0,
    triangles: 0,
    instances: 0,
    busy: false,
    updates: 0,
  };
  const levels = new Uint8Array(p.length / stride),
    head = new Int32Array(1700),
    link = new Int32Array(levels.length);
  const limits = [34000, 48500, 31000, 40500, 28000].map((x) => x * multiplier),
    used = new Int32Array(5);
  const hero = new Uint8Array(5);
  let kinds = 0;
  // A staging pass groups trees by distance without sorting or allocating per update.
  let stage = 0,
    index = 0,
    dist = 0,
    cursor = -1,
    far = false,
    x = 0,
    z = spawn,
    fx = Infinity,
    fz = Infinity,
    nx = Infinity,
    nz = Infinity,
    gx = Infinity,
    gz = Infinity;
  function begin(mode: number, X: number, Z: number) {
    x = X;
    z = Z;
    stage = mode;
    index = 0;
    if (mode === 3) {
      ring.start(x, z);
      return;
    }
    far = mode === 2;
    const list = far ? distant : near;
    for (let i = 0; i < list.length; i++) list[i].count = 0;
    hero.fill(0);
    kinds = 0;
    used.fill(0);
    head.fill(-1);
  }
  function scan(t: number) {
    const dx = ((t % 32) - 16) * 128 + 64 - x,
      dz = ((t >> 5) - 16) * 128 + 64 - z;
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (!far && !solids.sync(t, distance < 380)) {
      index--;
      return;
    }
    if (
      distance > (far ? 1690 : radii[3] + 108) ||
      (far && distance < radii[3] * 0.86 - 138)
    )
      return;
    for (let j = o[t]; j < o[t + 1]; j++) {
      const i = j * stride,
        k = p[i + 5];
      if (far && k >= 5) continue;
      const d = Math.floor(Math.sqrt((p[i] - x) ** 2 + (p[i + 2] - z) ** 2));
      if (k === 4 && p[i + 9] > 0.15 && d > 312) continue;
      if (k >= 5) {
        if (d < (k === 11 ? 90 : 42)) {
          const b = ground[k - 5];
          b.push(
            p[i],
            p[i + 1] - (k === 11 ? 0.16 : 0),
            p[i + 2],
            p[i + 3],
            p[i + 4],
            0,
            p[i + 7],
            -1,
            k === 11 ? 84 : 38,
          );
        }
        continue;
      }
      if (
        far
          ? d > q.view ||
            d < radii[3] * 0.86 - 48 ||
            p[i + 8] - 0.65 >
              0.35 * Math.min(1, (phone ? 435 : 690) ** 2 / (d * d))
          : d > radii[3] + 12
      )
        continue;
      link[j] = head[d];
      head[d] = j;
    }
  }
  function add(j: number, d: number) {
    const i = j * stride,
      k = p[i + 5],
      v = p[i + 6],
      a = p[i + 4],
      s = p[i + 3],
      lean = p[i + 9],
      tone = p[i + 7];
    const X = p[i],
      Y = p[i + 1] - 0.07,
      Z = p[i + 2];
    if (far) {
      const b = distant[k * 3 + v];
      if (
        used[3] < limits[3] * (adapt.group >= 2 ? 0.7 : 1) &&
        b.push(X, Y, Z, s, a, lean, tone, radii[3], q.view - 40)
      )
        used[3] += b.triangles;
      return;
    }
    const level = (levels[j] = lod(d, levels[j], radii, 3));
    let from = -1;
    for (let l = 0; l < 4; l++) {
      const cut = radii[l],
        b = detailed[k * 12 + l * 3 + v];
      if (l === 0 && phone && !hero[k] && kinds >= 3) continue;
      if ((l === 0 && level > 1) || (l === 1 && level > 2)) continue;
      if (d > cut + 6) {
        from = cut;
        continue;
      }
      if (used[l === 3 ? 4 : l] >= limits[l === 3 ? 4 : l]) continue;
      if (!b.push(X, Y, Z, s, a, lean, tone, from, cut)) continue;
      if (!l && !hero[k]) {
        hero[k] = 1;
        kinds++;
      }
      used[l === 3 ? 4 : l] += b.triangles;
      if (l >= 1 && d < cut - Math.max(2, Math.min(34, cut * 0.14)) - 6) break;
      from = cut;
    }
  }
  // Upload one batch at a time so a complete forest swap cannot monopolise a frame.
  let publishing = near;
  function publish(list: Batch[]) {
    publishing = list;
    index = 0;
    stage = 5;
  }
  function upload() {
    const b = publishing[index++],
      mesh = b.mesh;
    const old = mesh.isEnabled() ? mesh.thinInstanceCount : 0;
    if (old || b.count) b.publish();
    else mesh.thinInstanceCount = 0;
    if (b.count && scene.metadata.stream)
      scene.metadata.stream.uploaded += b.count * 80;
    const change = mesh.thinInstanceCount - old;
    stats.triangles += (change * mesh.getTotalIndices()) / 3;
    stats.instances += change;
    if (index === publishing.length) {
      stats.updates++;
      stage = 0;
    }
  }
  function slice() {
    if (stage === 5) {
      upload();
      return;
    }
    if (stage === 3) {
      if (ring.next()) {
        gx = x;
        gz = z;
        publish(blades);
      }
      return;
    }
    if (stage < 3) {
      scan(index++);
      if (index === 1024) {
        stage = 4;
        dist = 0;
        cursor = head[0];
      }
      return;
    }
    for (let n = 0; n < 48; n++) {
      if (cursor < 0) {
        if (++dist === head.length) {
          if (far) {
            fx = x;
            fz = z;
            publish(distant);
          } else {
            nx = x;
            nz = z;
            publish(near);
          }
          return;
        }
        cursor = head[dist];
      } else {
        add(cursor, dist);
        cursor = link[cursor];
      }
    }
  }
  const all = near.concat(distant, blades);
  let indoor = false;
  let group = 0;
  function tick(X: number, Z: number) {
    if (indoor !== !!scene.metadata.stream?.indoor) {
      indoor = !indoor;
      for (const batch of all)
        batch.mesh.setEnabled(!indoor && batch.count > 0);
    }
    if (indoor) return;
    if (!stage && adapt.group !== group) {
      group = adapt.group;
      fx = gx = Infinity;
      ring.reduced = group >= 1;
    }
    const start = performance.now();
    if (!stage) {
      if ((X - nx) ** 2 + (Z - nz) ** 2 > 16) begin(1, X, Z);
      else if ((X - fx) ** 2 + (Z - fz) ** 2 > 1024) begin(2, X, Z);
      else if ((X - gx) ** 2 + (Z - gz) ** 2 > 2.25) begin(3, X, Z);
    }
    while (stage && performance.now() - start < 0.36) slice();
    stats.busy =
      !!stage ||
      (X - nx) ** 2 + (Z - nz) ** 2 > 16 ||
      (X - gx) ** 2 + (Z - gz) ** 2 > 2.25 ||
      (X - fx) ** 2 + (Z - fz) ** 2 > 1024;
    stats.cpu = performance.now() - start;
    stats.peak = Math.max(stats.peak, stats.cpu);
  }
  // Start nearby colliders and grass first. Distant impostors stream via
  // the normal bounded tick after the render loop starts.
  fx = 0;
  fz = spawn;
  do {
    tick(0, spawn);
    if (stats.busy) await pause();
  } while (stats.busy);
  fx = Infinity;
  stats.busy = true;
  stats.peak = 0;
  function update(pos: Vector3, dt: number, stream = true) {
    foliage.wind.y += dt * 1.72;
    foliage.pushers[0].copyFrom(pos);
    if (stream) tick(pos.x, pos.z);
  }
  scene.metadata.vegetation = stats;
  return { space: solids.space, stats, data, foliage, tick, update };
}
