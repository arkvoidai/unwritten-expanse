import { cellId, type Cell } from "./reach";
export const stages = [
  "unloaded",
  "requested",
  "loaded-data",
  "built",
  "active",
  "unloading",
] as const;
type Stage = (typeof stages)[number];
export type Category =
  | "terrain"
  | "trees"
  | "rocks"
  | "colliders"
  | "water"
  | "buildings"
  | "load"
  | "unload";
const weights = {
  terrain: 240,
  trees: 45,
  rocks: 55,
  colliders: 210,
  water: 90,
  buildings: 110,
  load: 145,
  unload: 30,
};
export function priority(
  dx: number,
  dz: number,
  vx: number,
  vz: number,
  yaw: number,
  k: Category,
) {
  const d = Math.hypot(dx, dz);
  return (
    weights[k] -
    Math.min(d, Math.hypot(dx - 3 * vx, dz - 3 * vz)) +
    (90 * (dx * Math.sin(yaw) + dz * Math.cos(yaw))) / (1 + d)
  );
}
export function wanted(distance: number, loaded: boolean) {
  return distance < (loaded ? 814 : 608);
}
export class Origin {
  x = 0;
  z = 0;
  private listeners = new Set<(x: number, z: number) => void>();
  subscribe(fn: (x: number, z: number) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  update(x: number, z: number) {
    if (Math.hypot(x - this.x, z - this.z) < 2000) return;
    this.x = Math.round(x / 256) * 256;
    this.z = Math.round(z / 256) * 256;
    for (const fn of this.listeners) fn(this.x, this.z);
  }
}
type Job = {
  key: string;
  kind: Category;
  x: number;
  z: number;
  run: () => void;
  score: number;
};
export class Queue {
  jobs = new Map<string, Job>();
  cost: Record<string, number> = {};
  peak = 0;
  constructor(readonly now = () => performance.now()) {}
  add(key: string, kind: Category, x: number, z: number, run: () => void) {
    this.jobs.set(key, { key, kind, x, z, run, score: 0 });
    this.peak = Math.max(this.peak, this.jobs.size);
  }
  drain(
    until: number,
    x: number,
    z: number,
    vx: number,
    vz: number,
    yaw: number,
  ) {
    for (const key in this.cost) this.cost[key] = 0;
    for (const j of this.jobs.values())
      j.score = priority(j.x - x, j.z - z, vx, vz, yaw, j.kind);
    const ordered = [...this.jobs.values()].sort((a, b) => b.score - a.score);
    for (const j of ordered) {
      const t = this.now();
      if (t + 0.18 >= until) break;
      if ((j.kind === "trees" || j.kind === "terrain") && t + 0.58 >= until)
        continue;
      if (this.jobs.get(j.key) !== j) continue;
      this.jobs.delete(j.key);
      j.run();
      this.cost[j.kind] = (this.cost[j.kind] || 0) + this.now() - t;
    }
  }
}
export type Ticket = {
  cell: Cell;
  stage: Stage;
  bytes: number;
  generation: number;
};
export interface Client {
  request: (t: Ticket, ready: () => void) => void;
  build: (t: Ticket) => void;
  upload: (t: Ticket) => number;
  register: (t: Ticket) => void;
  release: (t: Ticket) => void;
}
export class StreamingManager {
  origin = new Origin();
  // Buildings are authored later. Each registered cell owns its cleanup.
  buildings?: (cell: Cell) => () => void;
  private cleanups = new Map<number, () => void>();
  queue: Queue;
  cells: Ticket[];
  live = new Set<Ticket>();
  bytes = 0;
  uploaded = 0;
  rate = 0;
  ms = 0;
  worst = 0;
  overruns = 0;
  indoor = false;
  terrainBusy = false;
  private samples: [number, number][] = [];
  private next = 0;
  private checkpoint = 0;
  private oldX = Infinity;
  private oldZ = Infinity;
  constructor(
    manifest: Cell[],
    public client: Client,
    readonly budget: number,
    readonly now = () => performance.now(),
  ) {
    this.cells = manifest.map((cell) => ({
      cell,
      stage: "unloaded",
      bytes: 0,
      generation: 0,
    }));
    this.queue = new Queue(now);
  }
  private enqueue(t: Ticket, k: Category, fn: () => void) {
    const c = t.cell,
      g = t.generation;
    this.queue.add("cell" + c.id, k, c.x + 128, c.z + 128, () => {
      if (g === t.generation) fn();
    });
  }
  request(t: Ticket) {
    const generation = ++t.generation;
    this.live.add(t);
    t.stage = "requested";
    this.enqueue(t, "load", () =>
      this.client.request(t, () => {
        if (generation !== t.generation) return;
        t.stage = "loaded-data";
        this.enqueue(t, "terrain", () => {
          this.client.build(t);
          t.stage = "built";
          this.enqueue(t, "terrain", () => {
            const bytes = this.client.upload(t);
            this.uploaded += bytes;
            const activate = () =>
              this.enqueue(t, "colliders", () => {
                this.client.register(t);
                t.stage = "active";
                this.bytes += t.bytes;
              });
            if (this.buildings && t.cell.buildings.length)
              this.enqueue(t, "buildings", () => {
                this.cleanups.set(t.cell.id, this.buildings!(t.cell));
                activate();
              });
            else activate();
          });
        });
      }),
    );
  }
  unload(t: Ticket) {
    if (t.stage === "active") this.bytes -= t.bytes;
    t.generation++;
    t.stage = "unloading";
    this.enqueue(t, "unload", () => {
      this.cleanups.get(t.cell.id)?.();
      this.cleanups.delete(t.cell.id);
      this.client.release(t);
      this.live.delete(t);
      t.bytes = 0;
      t.stage = "unloaded";
      this.oldX = Infinity;
    });
  }
  frame(
    x: number,
    z: number,
    vx: number,
    vz: number,
    yaw: number,
    schedule?: () => void,
  ) {
    const start = this.now();
    this.origin.update(x, z);
    const centre = cellId(x, z);
    const inside = this.cells[centre]?.cell.indoor ?? false;
    if (inside !== this.indoor) {
      this.indoor = inside;
      this.oldX = Infinity;
    }
    if (Math.hypot(this.oldX - x, this.oldZ - z) > 24) {
      this.oldX = x;
      this.oldZ = z;
      for (const t of this.live)
        if (
          t.stage !== "unloading" &&
          !wanted(Math.hypot(t.cell.x + 128 - x, t.cell.z + 128 - z), true)
        )
          this.unload(t);
      for (
        let j = Math.max(0, (centre >> 5) - 4);
        j <= Math.min(31, (centre >> 5) + 4);
        j++
      )
        for (
          let i = Math.max(0, (centre % 32) - 4);
          i <= Math.min(31, (centre % 32) + 4);
          i++
        ) {
          const t = this.cells[i + j * 32];
          if (!t || t.stage !== "unloaded") continue;
          const dx = t.cell.x + 128 - x,
            dz = t.cell.z + 128 - z;
          if (
            wanted(
              Math.min(
                Math.hypot(dx, dz),
                Math.hypot(dx - 3 * vx, dz - 3 * vz),
              ),
              false,
            )
          )
            this.request(t);
        }
    }
    schedule?.();
    this.queue.drain(start + this.budget, x, z, vx, vz, yaw);
    this.ms = this.now() - start;
    if (this.ms > this.budget) this.overruns++;
    if (start >= this.next) {
      this.rate = this.uploaded - this.checkpoint;
      this.checkpoint = this.uploaded;
      this.next = start + 1000;
    }
    while (this.samples.length && this.samples[0][0] < start - 10000)
      this.samples.shift();
    while (
      this.samples.length &&
      this.samples[this.samples.length - 1][1] <= this.ms
    )
      this.samples.pop();
    this.samples.push([start, this.ms]);
    this.worst = this.samples[0][1];
  }
}
