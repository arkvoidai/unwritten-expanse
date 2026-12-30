// Dual surface nets. Coordinates are in units of the formation radius.
// Keep a complete exterior shell of samples on all sides.
export function density(seed, arch = false, boulder = false, lean = 0) {
  const { hypot, sin, cos, abs, max, min } = Math;
  const phase = seed * 8.319;
  return (x, y, z) => {
    const t = (y + 0.54) / 5.54;
    const u =
      x - lean * t + 0.072 * sin(3 * y + phase) + 0.034 * sin(4 * z + y);
    const v = z + 0.09 * cos(y * 1.7 + phase) + 0.03 * sin(5 * x + y);
    const strata =
      0.032 * sin(13 * y + x * 0.8 + phase) + 0.016 * sin(31 * y + z);
    // Anisotropic waves, with long vertical correlation in the limestone.
    const r =
      0.81 +
      0.08 * cos(phase + 2 * y) +
      0.055 * sin(6 * u + 3 * v + phase + y) +
      0.045 * sin(11 * v - 9 * u + 0.68 * y) +
      0.041 * cos(22 * u + 14 * v + phase + y) +
      0.024 * sin(39 * v + 7 * u - 1.2 * y) +
      strata;
    const w =
      0.061 * sin(6 * x + phase) * cos(5 * z + 2 * y) +
      0.036 * sin(11 * x + 7 * z + 5 * y);
    if (boulder) return hypot(u, (y - 0.25) * 1.3, v * 1.16) - r - w;
    const taper =
      (0.19 + 0.09 * sin(phase)) * t +
      (0.12 + 0.07 * cos(phase)) * max(y - 3.5, 0) -
      0.15 * max(0.8 - y, 0);
    const wall = hypot(u * (arch ? 0.63 : 1), v * 1.17) - r + taper + w * 0.41;
    const crown =
      y -
      4.57 +
      (0.54 + 0.42 * cos(phase)) * hypot(u, v) +
      0.26 * sin(5 * u + phase) +
      0.19 * cos(v * 6 + phase) +
      w;
    let d = max(wall, crown, -0.54 - y);
    if (arch)
      d = max(
        d,
        0.49 -
          hypot((x - 0.06 * sin(z * 2)) * 0.94, max(0, y - 1.18) * 0.49) +
          w * 0.32,
      );
    return d;
  };
}
export function mesh(fn, n, boulder = false, arch = false) {
  const sx = n + 1,
    sy = (boulder ? n : Math.round(n * 1.62)) + 1,
    sz = n + 1,
    nx = arch ? 2.38 : 1.85,
    dx = (2 * nx) / n,
    dy = (boulder ? 2.7 : 6.72) / (sy - 1),
    dz = 3.1 / n;
  const strides = [1, sx, sx * sy],
    size = sx * sy * sz;
  const grid = new Float32Array(size),
    ids = new Uint32Array(size);
  for (let z = 0, k = 0; z < sz; z++)
    for (let y = 0; y < sy; y++)
      for (let x = 0; x < sx; x++, k++) {
        const d = fn(x * dx - nx, y * dy - 1.12, z * dz - 1.55);
        grid[k] =
          x * y * z === 0 || x === n || y === sy - 1 || z === n
            ? Math.abs(d) + 0.05
            : d;
      }
  // A checkerboard sign on a shared face would join four quads along
  // one edge. Outside grows monotonically, so the repair terminates.
  let changed;
  do {
    changed = false;
    for (let z = 0; z < n; z++)
      for (let y = 0; y < sy - 1; y++)
        for (let x = 0; x < n; x++) {
          const k = x + sx * (y + sy * z);
          for (let a = 0; a < 3; a++) {
            const j = k + strides[a],
              l = k + strides[(a + 1) % 3],
              m = j + l - k;
            if (
              grid[k] < 0 === grid[m] < 0 &&
              grid[j] < 0 === grid[l] < 0 &&
              grid[k] < 0 !== grid[j] < 0
            ) {
              const i =
                grid[k] < 0
                  ? grid[k] > grid[m]
                    ? k
                    : m
                  : grid[j] > grid[l]
                    ? j
                    : l;
              grid[i] = 0.001;
              changed = true;
            }
          }
        }
  } while (changed);
  const vertices = [],
    indices = [];
  for (let z = 0; z < n; z++)
    for (let y = 0; y < sy - 1; y++)
      for (let x = 0; x < n; x++) {
        const k = x + sx * (y + sy * z);
        let X = 0,
          Y = 0,
          Z = 0,
          count = 0;
        for (let c = 0; c < 8; c++) {
          const i = c & 1,
            j = (c >> 1) & 1,
            l = c >> 2;
          const a = k + i + j * sx + l * sx * sy;
          for (let axis = 0; axis < 3; axis++) {
            if (c & (1 << axis)) continue;
            const u = grid[a],
              v = grid[a + strides[axis]];
            if (u < 0 === v < 0) continue;
            const f = u / (u - v);
            X += i + (axis === 0 ? f : 0);
            Y += j + (axis === 1 ? f : 0);
            Z += l + (axis === 2 ? f : 0);
            count++;
          }
        }
        if (!count) continue;
        const px = (x + X / count) * dx - nx,
          py = (y + Y / count) * dy - 1.12,
          pz = (z + Z / count) * dz - 1.55;
        const id = (ids[k] = vertices.length / 7);
        const e = Math.max(0.022, dx * 0.35);
        const a = fn(px + e, py, pz) - fn(px - e, py, pz),
          b = fn(px, py + e, pz) - fn(px, py - e, pz),
          c = fn(px, py, pz + e) - fn(px, py, pz - e);
        const len = Math.hypot(a, b, c) || 1;
        let occ = 0;
        for (const step of [0.08, 0.21, 0.45])
          occ += Math.max(
            0,
            1 -
              fn(
                px + (a / len) * step,
                py + (b / len) * step,
                pz + (c / len) * step,
              ) /
                step,
          );
        vertices.push(
          px,
          py,
          pz,
          a / len,
          b / len,
          c / len,
          Math.max(0.45, 1 - 0.16 * occ),
        );
        for (let axis = 0; axis < 3; axis++) {
          if (grid[k] < 0 === grid[k + strides[axis]] < 0) continue;
          const u = strides[(axis + 1) % 3],
            v = strides[(axis + 2) % 3],
            i = ids[k - u],
            j = ids[k - u - v],
            l = ids[k - v];
          if (grid[k] < 0) indices.push(id, l, j, id, j, i);
          else indices.push(id, i, j, id, j, l);
        }
      }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint16Array(indices),
  };
}
