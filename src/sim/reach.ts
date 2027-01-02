export const cellSize = 256,
  extent = 4096,
  side = 32;
export const regions = [
  // base elevation, relief, moisture and tree density
  ["Veilspine", 0, 0, 0.52, 1],
  ["East terraces", 90, 290, 0.68, 0.82],
  ["Southeast folds", 150, 410, 0.79, 1],
  ["Southern combs", 62, 235, 0.45, 0.69],
  ["West ramparts", 320, 645, 0.28, 0.23],
  ["Northwest ice", 512, 718, 0.22, 0.08],
  ["Northern heath", 188, 370, 0.5, 0.48],
] as const;
export function region(x: number, z: number) {
  return Math.max(Math.abs(x), Math.abs(z)) < 2048
    ? 0
    : 1 + ((Math.floor((Math.atan2(z, x) * 3) / Math.PI + 0.5) + 6) % 6);
}
export const cellId = (x: number, z: number) =>
  Math.min(31, Math.max(0, 16 + Math.floor(x / 256))) +
  32 * Math.min(31, Math.max(0, 16 + Math.floor(z / 256)));
export type Feature = { x: number; z: number; name?: string };
export type Stamp = {
  kind: "river" | "building" | "road";
  id: string;
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
};
const order = { river: 0, building: 1, road: 2 };
export function exclusion(cell: Cell, x: number, z: number) {
  return cell.stamps.find(
    (p) => Math.abs(x - p.x) <= p.halfX && Math.abs(z - p.z) <= p.halfZ,
  );
}
export function manifest(
  rocks: Feature[],
  river: Feature[],
  all: Stamp[] = [],
) {
  const sorted = all
    .slice()
    .sort(
      (a, b) =>
        order[a.kind] - order[b.kind] ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  return Array.from({ length: 1024 }, (_, id) => {
    const x = ((id % 32) - 16) * 256,
      z = ((id >> 5) - 16) * 256;
    const biome = region(x + 128, z + 128);
    const stamps = sorted.filter(
      (p) =>
        Math.abs(p.x - x - 128) <= 128 + p.halfX &&
        Math.abs(p.z - z - 128) <= 128 + p.halfZ,
    );
    const marks = rocks
      .filter((p) => cellId(p.x, p.z) === id)
      .map((p) => p.name!);
    const vegetation = biome
      ? [id]
      : [0, 1, 32, 33].map((k) => x / 128 + 16 + (z / 128 + 16) * 32 + k);
    return {
      id,
      x,
      z,
      biome,
      terrain: biome ? [1024 + id] : vegetation.slice(),
      vegetation,
      rocks: marks,
      water: river.flatMap((p, i) => (cellId(p.x, p.z) === id ? [i] : [])),
      stamps,
      buildings: stamps.filter((s) => s.kind === "building").map((s) => s.id),
      colliders: ["ground", "trunks", ...marks],
      poi: [...marks,...stamps.filter(s=>s.kind==="building").map(s=>s.id)],
      indoor: false,
    };
  });
}
export type Cell = ReturnType<typeof manifest>[number];
export function sample(data: Uint16Array, x: number, z: number) {
  const u = Math.max(0, Math.min(1024, x / 8 + 512)),
    v = Math.max(0, Math.min(1024, z / 8 + 512));
  const i = Math.min(1023, Math.floor(u)),
    j = Math.min(1023, Math.floor(v)),
    k = i + 1025 * j,
    a = u - i,
    b = v - j;
  return (
    (a + b <= 1
      ? data[k] * (1 - a - b) + data[k + 1] * a + data[k + 1025] * b
      : data[k + 1026] * (a + b - 1) +
        data[k + 1] * (1 - b) +
        data[k + 1025] * (1 - a)) / 32
  );
}
