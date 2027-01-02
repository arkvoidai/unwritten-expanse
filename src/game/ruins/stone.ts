// Eight clipped corners. Shared edge rings keep the fracture sealed on all sides.
export function ashlar(detail: boolean) {
  const positions: number[] = [],
    indices: number[] = [],
    normals: number[] = [];
  const ring = [
    [-0.44, -0.5],
    [0.44, -0.5],
    [0.5, -0.44],
    [0.5, 0.44],
    [0.44, 0.5],
    [-0.44, 0.5],
    [-0.5, 0.44],
    [-0.5, -0.44],
  ];
  const rows = detail
    ? [-0.5, -0.464, -0.095, -0.069, -0.044, 0.462, 0.5]
    : [-0.5, 0.5];
  rows.forEach((y, j) => {
    for (let i = 0; i < 8; i++) {
      const [x, z] = ring[i],
        lip = detail && Math.abs(y) === 0.5;
      const split = detail && j >= 2 && j <= 4;
      const f = lip ? 0.928 : split && j === 3 ? 0.964 : 1;
      const dy = split ? 0.065 * Math.sin(i * 7.4) : 0;
      positions.push(x * f, y + dy, z * f);
      const nx = Math.abs(x) > 0.45 ? Math.sign(x) : 0.15 * Math.sign(x),
        nz = Math.abs(z) > 0.45 ? Math.sign(z) : 0.15 * Math.sign(z);
      const ny = lip ? Math.sign(y) * 4 : split ? (j - 3) * -0.35 : 0;
      const l = Math.hypot(nx, ny, nz);
      normals.push(nx / l, ny / l, nz / l);
      if (j) {
        const a = (j - 1) * 8 + i,
          b = (j - 1) * 8 + ((i + 1) % 8);
        indices.push(a, b, a + 8, b, b + 8, a + 8);
      }
    }
  });
  for (const top of [false, true]) {
    const start = positions.length / 3;
    for (let i = 0; i < 8; i++) {
      const k = ((top ? rows.length - 1 : 0) * 8 + i) * 3;
      positions.push(positions[k], positions[k + 1], positions[k + 2]);
      normals.push(0, top ? 1 : -1, 0);
      if (i > 1)
        indices.push(
          start,
          start + i - (top ? 1 : 0),
          start + i - (top ? 0 : 1),
        );
    }
  }
  return { positions, normals, indices };
}
