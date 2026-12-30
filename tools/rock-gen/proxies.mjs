// Conservative slabs. Project each triangle's extent into every YZ cell
// it touches, retaining a separate span for each leg of a gate.
export function proxies(v, f, small = false) {
  const out = new Map(),
    step = small ? 1.8 : 0.2;
  for (let k = 0; k < f.length; k += 3) {
    const a = f[k] * 7,
      b = f[k + 1] * 7,
      c = f[k + 2] * 7;
    const lo = Math.min(v[a], v[b], v[c]),
      hi = Math.max(v[a], v[b], v[c]);
    for (
      let y = Math.floor(Math.min(v[a + 1], v[b + 1], v[c + 1]) / step);
      y <= Math.floor(Math.max(v[a + 1], v[b + 1], v[c + 1]) / step);
      y++
    )
      for (
        let z = Math.floor(Math.min(v[a + 2], v[b + 2], v[c + 2]) / step);
        z <= Math.floor(Math.max(v[a + 2], v[b + 2], v[c + 2]) / step);
        z++
      ) {
        const key = y * 1000 + z * 2 + (lo > 0 ? 1 : 0);
        const box = out.get(key) ?? [
          lo,
          hi,
          y * step,
          (y + 1) * step,
          z * step,
          (z + 1) * step,
        ];
        box[0] = Math.min(box[0], lo);
        box[1] = Math.max(box[1], hi);
        out.set(key, box);
      }
  }
  // Tighten cell limits with global bounds.
  const boxes = [...out.values()];
  for (let axis = 1; axis <= 2; axis++) {
    let low = Infinity,
      high = -Infinity;
    for (let k = axis; k < v.length; k += 7) {
      low = Math.min(low, v[k]);
      high = Math.max(high, v[k]);
    }
    for (const b of boxes) {
      b[axis * 2] = Math.max(low, b[axis * 2]);
      b[axis * 2 + 1] = Math.min(high, b[axis * 2 + 1]);
    }
  }
  return boxes;
}
