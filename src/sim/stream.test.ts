import { it, expect } from "vitest";
import { cellId, manifest } from "./reach";
import { priority, wanted, Queue, Origin, StreamingManager } from "./stream";
it("prioritizes predicted arrival, gaze and collision safety", () => {
  expect(priority(350, 0, 60, 0, 0, "load")).toBeGreaterThan(
    priority(-350, 0, 60, 0, 0, "load"),
  );
  expect(priority(0, 20, 0, 0, 0, "colliders")).toBeGreaterThan(
    priority(0, -20, 0, 0, 0, "trees"),
  );
});
it("yields before starting work after the deadline", () => {
  let time = 0;
  const q = new Queue(() => time);
  for (let j = 0; j < 9; j++)
    q.add(String(j), "load", 0, 0, () => (time += 0.5));
  q.drain(2, 0, 0, 0, 0, 0);
  expect(time).toBe(2);
  expect(q.jobs.size).toBe(5);
});
it("keeps the active band across jitter and releases accounting", () => {
  const cells = manifest([], []);
  const m = new StreamingManager(
    cells,
    {
      request: (_, done) => done(),
      build: (t) => (t.bytes = 15),
      register: () => {},
      upload: () => 12,
      release: () => {},
    },
    2,
    () => 0,
  );
  for (let i = 0; i < 8; i++) m.frame(i % 2 ? 1 : -1, 0, 0, 0, 0);
  expect(m.bytes).toBe(m.live.size * 15);
  expect(m.cells[cellId(1, 1)].generation).toBe(1);
  expect(wanted(650, true)).toBe(true);
  expect(wanted(650, false)).toBe(false);
  for (const t of m.live) m.unload(t);
  m.queue.drain(2, 0, 0, 0, 0, 0);
  expect(m.bytes).toBe(0);
  expect(m.live.size).toBe(0);
});
it("invalidates late async results", () => {
  let ready = () => {};
  const m = new StreamingManager(
    manifest([], []),
    {
      request: (_, done) => (ready = done),
      build: () => {},
      register: () => {},
      upload: () => 0,
      release: () => {},
    },
    2,
    () => 0,
  );
  m.request(m.cells[0]);
  m.queue.drain(2, 0, 0, 0, 0, 0);
  m.unload(m.cells[0]);
  ready();
  m.queue.drain(2, 0, 0, 0, 0, 0);
  expect(m.cells[0].stage).toBe("unloaded");
});
it("keeps world positions invariant over multiple shifts", () => {
  const origin = new Origin();
  const objects = [
    [-3480, 3298],
    [2, -100],
    [3200.5, 1000],
  ];
  const local = structuredClone(objects);
  origin.subscribe((x, z) =>
    objects.forEach(([a, b], i) => (local[i] = [a - x, b - z])),
  );
  for (const x of [-3990, -30, 2840]) {
    origin.update(x, x);
    expect(local.map(([a, b]) => [a + origin.x, b + origin.z])).toEqual(
      objects,
    );
  }
});
it("indexes all seven regions and stable landmark references", () => {
  const a = manifest([{ x: -25, z: 0, name: "arch" }], []);
  expect(a).toEqual(manifest([{ x: -25, z: 0, name: "arch" }], []));
  expect(new Set(a.map((c) => c.biome)).size).toBe(7);
  expect(a[cellId(-25, 0)].rocks).toEqual(["arch"]);
});
import { exclusion, sample, type Stamp } from "./reach";
it("orders persistent stamps across borders and reclaims building resources", () => {
  const stamps: Stamp[] = (["road", "building", "river"] as const).map(
    (kind) => ({ kind, id: kind, x: 0, z: 0, halfX: 15, halfZ: 15 }),
  );
  const cells = manifest([], [], stamps);
  expect(cells).toEqual(manifest([], [], stamps.reverse()));
  for (const x of [-1, 1])
    expect(exclusion(cells[cellId(x, 1)], x, 1)?.kind).toBe("river");
  let count = 0;
  const m = new StreamingManager(
    cells,
    {
      request: (_, done) => done(),
      build: () => {},
      register: () => {},
      release: () => {},
      upload: () => 0,
    },
    2,
    () => 0,
  );
  m.buildings = () => {
    count++;
    return () => {
      count--;
    };
  };
  for (let i = 0; i < 6; i++) m.frame(0, 0, 0, 0, 0);
  expect(count).toBe(4);
  for (const t of m.live) m.unload(t);
  m.queue.drain(2, 0, 0, 0, 0, 0);
  expect(count).toBe(0);
});
it("samples the same two planar faces as the fine geometry", () => {
  const g = new Uint16Array(1025 ** 2);
  g[1026] = 320;
  expect(sample(g, -4092, -4092)).toBe(0);
  expect(sample(g, -4090, -4090)).toBe(5);
});
import { CharacterController, Intent } from "./motion";
it("runs across both sides of the former boundary without clamping either axis", () => {
  for (const sign of [-1, 1]) {
    const p = new CharacterController(() => 0),
      i = new Intent();
    p.x = p.z = sign * 2040;
    i.a = i.b = sign;
    i.sprint = true;
    for (let k = 0; k < 300; k++) p.step(i);
    expect(sign * p.x).toBeGreaterThan(2065);
    expect(sign * p.z).toBeGreaterThan(2065);
  }
});
