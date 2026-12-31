import { it, expect } from "vitest";
import { createHash } from "node:crypto";
import { mesh, density } from "./nets.mjs";
import { proxies } from "./proxies.mjs";
import marks from "../../world/landmarks.json";
import { Space } from "../../src/sim/space";
import { CharacterController, Intent } from "../../src/sim/motion";
it("repeats only for the same density seed", () => {
  const hash = (s) =>
    createHash("sha256")
      .update(mesh(density(s), 26).vertices)
      .digest("hex");
  expect(hash(44)).toEqual(hash(44));
  expect(hash(43)).not.toEqual(hash(44));
});
it("closes each LOD, with finite normals, bounded silhouettes and conservative collision", () => {
  for (let i = 0; i < marks.length + 24; i++) {
    const small = i >= marks.length,
      m = marks[i] ?? {},
      fn = density(i + 932, m.arch, small, m.lean);
    for (const [lod, n] of (small ? [12, 7, 5] : [56, 26, 11]).entries()) {
      const { vertices: v, indices: f } = mesh(fn, n, small, m.arch);
      if (!small) {
        expect(f.length / 3).toBeGreaterThanOrEqual([15000, 3000, 500][lod]);
        expect(f.length / 3).toBeLessThanOrEqual([40000, 8000, 1000][lod]);
      }
      const edges = new Map();
      for (let k = 0; k < f.length; k++) {
        const a = f[k],
          b = f[k % 3 === 2 ? k - 2 : k + 1],
          key = Math.min(a, b) * 65536 + Math.max(a, b);
        edges.set(key, (edges.get(key) || 0) + 1);
      }
      expect(
        [...edges.values()].every((n) => n === 2),
        i + " LOD" + lod,
      ).toBe(true);
      const boxes = lod ? null : proxies(v, f, small);
      expect(v.every(Number.isFinite)).toBe(true);
      for (let j = 0; j < v.length; j += 7) {
        const x = v[j],
          y = v[j + 1],
          z = v[j + 2];
        if (
          Math.abs(x) > 2.38 ||
          Math.abs(z) > 1.56 ||
          y > 5.6 ||
          y < -1.12 ||
          Math.abs(Math.hypot(v[j + 3], v[j + 4], v[j + 5]) - 1) > 0.001
        )
          throw Error("bounds or normal " + i);
        if (
          boxes &&
          !boxes.some(
            ([l, r, b, t, p, q]) =>
              l <= x && r >= x && b <= y && t >= y && p <= z && q >= z,
          )
        )
          throw Error("open slab");
      }
    }
  }
}, 30000);
it("glides against the long face of a generated wall and resists the outer edge", () => {
  const s = new Space(),
    p = new CharacterController(() => 0, s),
    i = new Intent();
  const g = mesh(density(932), 56);
  const b = proxies(g.vertices, g.indices).sort(
    (a, b) => b[1] - b[0] - (a[1] - a[0]),
  )[0];
  s.addCollider({
    kind: "box",
    halfX: (b[1] - b[0]) * 30,
    halfZ: 6,
    x: 0,
    z: 6,
    bottom: -1,
    top: 10,
  });
  p.z = -1;
  i.a = i.b = 1;
  i.sprint = true;
  for (let j = 0; j < 180; j++) {
    p.step(i);
    expect(p.z).toBeLessThan(-0.24);
  }
  expect(p.x).toBeGreaterThan(15);
  p.x = 3980;
  i.b = 0;
  for (let j = 0; j < 1600; j++) p.step(i);
  expect(p.x).toBeGreaterThan(4000);
  expect(p.x).toBeLessThan(4041);
  i.a = -1;
  for (let j = 0; j < 900; j++) p.step(i);
  expect(p.x).toBeLessThan(3950);
});

it("leaves a traversable arch opening between two solid abutments", () => {
  const m = marks.find((m) => m.name === "CloudGate");
  const g = mesh(
    density(932 + marks.indexOf(m), m.arch, false, m.lean),
    56,
    false,
    true,
  );
  const space = new Space();
  for (const [a, b, c, d, e, f] of proxies(g.vertices, g.indices)) {
    space.addCollider({
      kind: "box",
      x: ((a + b) * m.radius) / 2,
      z: ((e + f) * m.radius) / 2,
      halfX: ((b - a) * m.radius) / 2 + 0.01,
      halfZ: ((f - e) * m.radius) / 2 + 0.01,
      bottom: (c * m.height) / 4.55 - 0.01,
      top: (d * m.height) / 4.55 + 0.01,
    });
  }
  const i = new Intent();
  i.b = 1;
  i.sprint = true;
  for (const x of [-33, 0, 33]) {
    const p = new CharacterController(() => 0, space);
    p.x = x;
    p.z = -55;
    for (let j = 0; j < 860; j++) {
      p.step(i);
      if (space.queryCapsule(p.x, p.y, p.z, 0.25, 1.75))
        throw Error("capsule inside gate");
    }
    if (!x) expect(p.z).toBeGreaterThan(53);
    else expect(p.z).toBeLessThan(-10);
  }
});
