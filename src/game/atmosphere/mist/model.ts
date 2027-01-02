const sat = (x: number) => Math.max(0, Math.min(1, x));
export function cold(curvature: number, rise: number, flow: number) {
  return sat(
    (0.32 +
      0.34 * sat(0.45 + curvature / 14) +
      0.34 * sat(Math.log2(1 + flow) / 12)) *
      Math.exp(-rise / 42),
  );
}
export function column(a: number, b: number) {
  const d = Math.abs(a - b) / 58;
  return (
    Math.exp((45 - Math.min(a, b)) / 58) *
    (d < 0.001 ? 1 - d / 2 : -Math.expm1(-d) / d)
  );
}
export function density(
  y: number,
  pool: number,
  humidity: number,
  wisp: number,
  strength: number,
) {
  return sat(
    column(y, y) *
      (0.14 + 0.66 * pool + 0.55 * humidity) *
      (0.48 + wisp) *
      strength,
  );
}
export function cover(overcast: number) {
  return sat(0.33 + 0.66 * overcast);
}
export function budget(desktop: boolean, low: boolean, loss: number) {
  const steps = desktop ? 24 : 12;
  return {
    droplets: loss < 1,
    particles: (desktop ? 280 : low ? 80 : 144) >> (loss >= 2 ? 1 : 0),
    divisor: (desktop ? 4 : 8) * (loss >= 3 ? 2 : 1),
    steps: low ? 0 : loss >= 4 ? steps / 2 : steps,
    detail: loss < 5,
  };
}
export function project(x: number, y: number, z: number) {
  return {
    u: 0.5 + (0.5 * x) / Math.max(0.001, z),
    v: 0.5 + (0.5 * y) / Math.max(0.001, z),
    visible: z > 0 && Math.max(Math.abs(x), Math.abs(y)) < z,
  };
}
