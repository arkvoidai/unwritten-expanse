export const tiers = ["low", "medium", "high", "ultra"] as const;
export type Tier = (typeof tiers)[number];
function tier(
  dpr: number,
  cascades: number,
  map: number,
  range: number,
  density: number,
  radii: number[],
  grass: number,
  rock: number[],
  terrain: number,
  particles: number,
  ik: number,
  view: number,
  target: number,
) {
  return {
    dpr,
    cascades,
    map,
    range,
    density,
    radii,
    grass,
    rock,
    terrain,
    particles,
    ik,
    view,
    target,
    water: target === 60 ? "detailed" : "mobile",
    lights: target === 60 ? 12 : 4,
    post: true,
  };
}
export const profiles = {
  low: tier(
    1,
    2,
    768,
    105,
    0.68,
    [9, 21, 53, 190],
    0.74,
    [65, 255, 360],
    1.25,
    90,
    8,
    1040,
    30,
  ),
  medium: tier(
    1.25,
    3,
    1024,
    150,
    0.94,
    [11, 27, 67, 250],
    0.59,
    [80, 331, 400],
    1.5,
    180,
    14,
    1500,
    30,
  ),
  high: tier(
    1.5,
    3,
    1280,
    235,
    1.38,
    [14, 33, 80, 410],
    0.5,
    [105, 367, 605],
    1.75,
    270,
    17,
    1550,
    60,
  ),
  ultra: tier(
    1.5,
    4,
    1536,
    400,
    2,
    [16, 39, 97, 600],
    0.45,
    [135, 410, 800],
    2,
    390,
    19,
    1590,
    60,
  ),
};
export type Profile = {
  renderer: string;
  gpu: boolean;
  texture: number;
  ram: number;
  cores: number;
  pixels: number;
  mobile: boolean;
};
export function choose(p: Profile): Tier {
  if (
    p.texture < 8192 ||
    p.ram < 4 ||
    p.cores <= 4 ||
    /swiftshader|llvmpipe|adreno.*[45]\d\d|mali-g5[12]/i.test(p.renderer)
  )
    return "low";
  const fast =
    p.gpu || /rtx|radeon rx|apple m|adreno.*[78]\d\d/i.test(p.renderer);
  if (p.mobile)
    return fast && p.ram >= 8 && p.cores >= 8 && p.pixels < 5000000
      ? "high"
      : "medium";
  return fast && p.ram >= 8 && p.cores >= 8 && p.texture >= 16384
    ? "ultra"
    : "high";
}
export function valid(t: unknown): t is Tier {
  return tiers.includes(t as Tier);
}
export class Adaptive {
  scale = 1;
  group = 0;
  postLoss = 0;
  private samples = new Float32Array(48);
  private cursor = 0;
  private sum = 0;
  private elapsed = 0;
  private good = 0;
  constructor(public target = 30) {}
  reset() {
    this.elapsed = this.good = this.cursor = this.sum = 0;
    this.samples.fill(0);
  }
  sample(ms: number, motion: boolean) {
    if (ms <= 0 || !Number.isFinite(ms)) return;
    ms = Math.min(200, ms);
    const i = this.cursor++ % 48;
    this.sum += ms - this.samples[i];
    this.samples[i] = ms;
    this.elapsed += ms;
    const avg = this.sum / 48;
    if (this.cursor < 48) return;
    this.good = avg < (this.target === 60 ? 17.6 : 27) ? this.good + ms : 0;
    if (this.elapsed < 3000 || motion) return;
    if (avg > 1100 / this.target) {
      if (this.scale > 0.6)
        this.scale = Math.max(0.6, +(this.scale - 0.05).toFixed(2));
      else {
        this.postLoss = Math.min(5, this.postLoss + 1);
        this.group = Math.min(3, this.group + 1);
      }
    } else if (this.good >= 12000) {
      if (this.postLoss) {
        this.postLoss--;
        this.group = Math.min(3, this.postLoss);
      } else this.scale = Math.min(1, +(this.scale + 0.05).toFixed(2));
    } else return;
    this.reset();
  }
}

export function webKit(userAgent: string) {
  return /AppleWebKit/.test(userAgent) && !/Chrom(e|ium)/.test(userAgent);
}
