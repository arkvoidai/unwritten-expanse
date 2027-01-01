export const flickers = { steady: 0, oil: 0.035, candle: 0.06, torch: 0.09 };
export type Light = {
  x: number;
  y: number;
  z: number;
  power: number;
  importance: number;
  category: "lantern" | "torch" | "interior" | "magic" | "cinematic";
  preset: keyof typeof flickers;
  cone?: [number, number, number, number];
};
export function flame(l: Light, t: number) {
  const phase = t * 4 + l.z * 5 + l.x;
  return (
    1 +
    flickers[l.preset] *
      (0.65 * Math.sin(phase) + 0.35 * Math.sin(phase * 2.34))
  );
}
export function score(l: Light, x: number, y: number, z: number, yaw: number) {
  const dx = l.x - x,
    dz = l.z - z,
    d = 1 + dx * dx + (l.y - y) ** 2 + dz * dz;
  const facing = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / Math.sqrt(d);
  return (
    Math.max(0, 1 / d - 1 / 900) * l.power * l.importance * (1 + 0.5 * facing)
  );
}
export class LightManager {
  lights: Light[] = [];
  slots: Array<{ light?: Light; gain: number }>;
  private ranks: number[] = [];
  constructor(public cap: number) {
    this.slots = Array.from({ length: cap }, () => ({ gain: 0 }));
  }
  add(l: Light) {
    this.lights.push(l);
    return l;
  }
  update(dt: number, x: number, y: number, z: number, yaw: number) {
    const winners = this.ranks;
    winners.length = 0;
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      let s = score(l, x, y, z, yaw);
      if (!s) continue;
      for (const slot of this.slots) if (slot.light === l) s *= 1.25;
      let j = 0;
      while (j < winners.length && winners[j] >= s) j += 2;
      if (j >= this.cap * 2) continue;
      winners.splice(j, 0, s, i);
      if (winners.length > 2 * this.cap) winners.length -= 2;
    }
    // Preserve slot identity until its old contribution is completely dark.
    const step = Math.min(dt, 0.1) * 3;
    for (const slot of this.slots) {
      let keep = false;
      for (let j = 1; j < winners.length; j += 2)
        if (slot.light === this.lights[winners[j]]) {
          keep = true;
          winners[j] = -1;
          break;
        }
      slot.gain = Math.max(0, Math.min(1, slot.gain + (keep ? step : -step)));
      if (!slot.gain) slot.light = undefined;
    }
    let k = 1;
    for (const slot of this.slots)
      if (!slot.light) {
        while (k < winners.length && winners[k] < 0) k += 2;
        if (k >= winners.length) break;
        slot.light = this.lights[winners[k]];
        slot.gain = step;
        k += 2;
      }
  }
}
export const deck = 152.77;
export function landing(x: number, z: number) {
  if (z > -251 || z < -276.5) return -Infinity;
  if (z <= -257.48) return Math.abs(x) <= 5.5 ? deck : -Infinity;
  return Math.abs(x) <= 2.4
    ? 151.33 + 0.18 * Math.floor((-251 - z) / 0.72)
    : -Infinity;
}
export function interior(x: number, y: number, z: number) {
  const a = Math.max(
    0,
    Math.min(
      1,
      Math.min(
        5.6 - Math.abs(x),
        5.7 - Math.abs(z + 271),
        2.7 - Math.abs(y - deck - 1.95),
      ) / 1.4,
    ),
  );
  return a * a * (3 - 2 * a);
}
export function irradiance(sh: number[], x: number, y: number, z: number) {
  return Math.max(0, sh[0] + sh[1] * x + sh[2] * y + sh[3] * z);
}
