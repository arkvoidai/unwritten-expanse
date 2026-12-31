const { sin, cos, abs, min, max, floor, sqrt, PI } = Math;
const tau = 2 * PI,
  fract = (x) => x - floor(x),
  clamp = (x) => min(1, max(0, x));
function hash(x, y, seed) {
  let a = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  a = Math.imul(a ^ (a >>> 13), 1274126177);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
const mod = (a, n) => ((a % n) + n) % n;
function noise(x, y, n, m, s) {
  x *= n;
  y *= m;
  const i = floor(x),
    j = floor(y),
    sample = (a, b) => hash(mod(i + a, n), mod(j + b, m), s);
  let u = x - i,
    v = y - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  return (
    ((1 - u) * sample(0, 0) + u * sample(1, 0)) * (1 - v) +
    ((1 - u) * sample(0, 1) + u * sample(1, 1)) * v
  );
}
function cells(x, y, n, m, s) {
  x *= n;
  y *= m;
  let a = 8,
    b = 8;
  for (let i = floor(x) - 1; i <= floor(x) + 1; i++)
    for (let j = floor(y) - 1; j <= floor(y) + 1; j++) {
      const u = mod(i, n),
        v = mod(j, m),
        d =
          (i + 0.16 + 0.68 * hash(u, v, s) - x) ** 2 +
          (j + 0.16 + 0.68 * hash(v, u, s + 711) - y) ** 2;
      if (d < a) {
        b = a;
        a = d;
      } else if (d < b) b = d;
    }
  return [sqrt(a), sqrt(b) - sqrt(a)];
}
const hues = [
  [115, 128, 73],
  [145, 115, 84],
  [170, 166, 154],
  [143, 138, 127],
  [98, 74, 56],
  [111, 85, 64],
  [119, 133, 83],
  [110, 84, 61],
  [206, 198, 177],
  [99, 103, 101],
  [147, 141, 127],
  [90, 105, 57],
  [144, 148, 118],
  [143, 98, 76],
  [156, 151, 138],
  [79, 100, 54],
];
// All lattice frequencies and warps repeat after one unit in both axes.
export function sample(i, x, y, s = 7341) {
  const f = (n, m = n) => noise(x, y, n, m, s + i * 7919 + n);
  const large = f(4),
    mid = f(13),
    grain = f(121),
    dust = f(227);
  const fb = 0.48 * large + 0.27 * mid + 0.15 * f(33) + 0.1 * grain;
  const u = x + 0.085 * (fb - 0.5),
    v = y + 0.06 * (mid - 0.5);
  let h = 0.49 + 0.38 * (fb - 0.5) + 0.12 * (grain - 0.5),
    rough = 0.8,
    stain = 0,
    green = 0,
    tone = 1,
    chip = 0;
  let rain = noise(u, y, 47, 3, s) * 0.55 + noise(x, y, 93, 2, s) * 0.45;
  // Accumulate runoff from uphill sources, periodically wrapping at the
  // course boundary. Ridge distortion bends the darker paths into furrows.
  if (i === 2 || i === 8) {
    let sum = 0,
      weight = 0;
    for (let j = 0; j < 7; j++) {
      const w = 1 / (1 + j * 0.3);
      sum += w * noise(x + 0.022 * (mid - 0.5), y + j * 0.041, 68, 8, s + 51);
      weight += w;
    }
    rain = 0.63 * rain + (0.37 * sum) / weight;
  }
  if (i === 2 || i === 3 || i === 1 || i === 12 || i === 14) {
    const [r, gap] = cells(u, v, i === 2 ? 6 : 19, i === 2 ? 5 : 21, s);
    const crack = clamp(1 - gap * (i === 2 ? 28 : 12));
    const layer = sin(
      tau * (7 * y + 0.33 * large + 0.18 * mid + 0.12 * sin(tau * x)),
    );
    if (i === 2) {
      const runoff = clamp((rain - 0.51) * 3) * (0.48 + 0.52 * f(8, 2));
      stain = 0.44 * runoff + 0.15 * clamp((0.22 - dust) * 6);
      h += 0.11 * layer + 0.14 * (rain - 0.5) - 0.36 * crack - 0.09 * stain;
      green = clamp((fb + 0.15 * grain - 0.69) * 7) * 0.67;
      chip = clamp((0.29 - fb + 0.07 * grain) * 9) * 0.46;
    } else if (i === 14) {
      const smooth = sin(PI * x) ** 6;
      rough -= 0.51 * smooth;
      h -= 0.09 * smooth + 0.1 * crack;
    } else {
      const pebble = clamp(1 - r * 2.45);
      h += i === 1 ? pebble * 0.27 : 0.18 * (1 - r) - 0.22 * crack;
      tone += i === 1 ? pebble * 0.32 : 0.12 * (mid - 0.5);
      if (i === 12) green = clamp((0.52 - r) * 8 + grain - 0.5);
    }
  } else if (i >= 4 && i <= 7) {
    const bent = x + 0.046 * sin(tau * y) + 0.04 * noise(x, y, 6, 2, s);
    const rib = noise(bent, y, 23, 4, s),
      fine = noise(bent, y, 101, 6, s);
    const check = clamp((0.26 - rib) * 6) * clamp((0.76 - large) * 3);
    h += 0.22 * (rib - 0.5) + 0.13 * (fine - 0.5) - 0.27 * check;
    stain = 0.19 * check;
    if (i === 5) h -= 0.26 * clamp(1 - cells(bent, y, 12, 6, s)[1] * 11);
    if (i === 6) {
      const node = Math.exp(-((fract(y * 2 + 0.018 * large) - 0.5) ** 2) * 560);
      h = 0.4 + 0.22 * node + 0.1 * f(71, 2);
      rough = 0.52;
      stain = 0.19 * node;
    }
    if (i === 7) {
      const ring = sin(tau * (27 * bent + 0.7 * sin(tau * x) + 0.3 * mid));
      h = 0.43 + 0.06 * ring + 0.12 * fine - 0.16 * check;
      stain +=
        0.35 * clamp((0.1 - Math.hypot(x - 0.48, (y - 0.28) * 0.47)) * 11) +
        0.12 * f(54, 3);
      tone += 0.074 * ring + 0.065 * f(4, 81);
    }
  } else if ([8, 9, 10, 13].includes(i)) {
    const rows = i === 9 ? 6 : 8,
      cols = i === 9 ? 8 : 4;
    const yy = y * rows + 0.024 * (mid - 0.5),
      j = floor(yy),
      xx = x * cols + 0.5 * mod(j, 2) + 0.02 * (grain - 0.5);
    const a = fract(xx),
      b = fract(yy),
      joint = clamp(1 - min(a, 1 - a, b, 1 - b) * 21);
    const unit = hash(mod(floor(xx), cols), mod(j, rows), s);
    tone += 0.22 * (unit - 0.5);
    h += 0.11 * (unit - 0.5) - 0.26 * joint;
    if (i === 9) {
      h += 0.19 * sin(PI * a) + 0.15 * b;
      green = joint * clamp((fb - 0.41) * 6);
      rough = 0.61;
    }
    if (i === 8) {
      const flake = clamp((0.32 - fb + 0.12 * (grain - 0.5)) * 28);
      h = 0.63 + 0.09 * (grain - 0.5) + flake * (h - 0.71);
      chip = flake;
      stain = 0.38 * clamp((rain + large - 0.97) * 1.6);
      tone = 1 + 0.08 * flake;
    }
  } else {
    h += 0.21 * f(73, 124) + 0.17 * dust - 0.12;
    if (i === 11)
      green = clamp(
        (0.62 - fb + 0.18 * (4 * mid - f(7) - f(19) - large - grain)) * 4,
      );
  }
  const ao = clamp(0.94 + 0.73 * (h - 0.5));
  const rgb = hues[i].map((a, k) =>
    clamp(
      (((a * (1 - green) + [79, 99, 54][k] * green) * (1 - chip) +
        [151, 108, 78][k] * chip) /
        255) *
        (tone +
          0.53 * (fb - 0.5) +
          0.25 * (grain - 0.5) +
          0.14 * (dust - 0.5) -
          stain +
          0.44 * (h - 0.5)),
    ),
  );
  return [
    ...rgb,
    clamp(h),
    ao,
    clamp(rough + 0.18 * (mid - 0.5) - 0.35 * stain),
    0,
  ];
}
export function normal(l, r, b, t, k) {
  const x = (l - r) * k,
    y = (b - t) * k,
    z = 1 / Math.hypot(x, y, 1);
  return [x * z, y * z, z];
}
export function bake(i, n, seed) {
  const pixels = new Uint8ClampedArray(n * n * 7);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const p = sample(i, x / (n - 1), y / (n - 1), seed);
      for (let j = 0; j < 7; j++) pixels[(x + y * n) * 7 + j] = p[j] * 255;
    }
  }
  return pixels;
}
