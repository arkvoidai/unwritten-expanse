export const ids = [
  "grass",
  "soil",
  "limestone",
  "scree",
  "bark",
  "pine",
  "bamboo",
  "timber",
  "plaster",
  "tile",
  "masonry",
  "moss",
  "lichen",
  "brick",
  "steps",
  "foliage",
] as const;
export type Surface = (typeof ids)[number];
export type Grade = "low" | "medium" | "high";
export const channels = {
  albedo: "colour.rgb",
  normal: "relief.rg",
  height: "relief.b",
  orm: "orm.rgb",
} as const;
export function definition(id: Surface) {
  const stone = ["limestone", "scree", "masonry", "steps"].includes(id);
  const metres =
    (
      {
        limestone: 3.2,
        grass: 1.72,
        soil: 1.3,
        bark: 1.1,
        pine: 1.3,
        bamboo: 0.75,
        moss: 0.8,
        tile: 1.5,
      } as Partial<Record<Surface, number>>
    )[id] ?? 2;
  const parallax = stone ? 0.027 : 0.012;
  return {
    id,
    index: ids.indexOf(id),
    metres,
    channels,
    triplanar: stone,
    wet: id === "soil" ? 0.84 : stone ? 0.68 : 0.42,
    snow: id === "bamboo" ? 0.4 : 1,
    translucency: id === "foliage" ? 0.18 : 0,
    tint: [0.89, 1.09],
    atmosphere: "fogFragment",
    receiveShadows: true,
    tiers: {
      low: { reads: 2, parallax: 0, size: 1024 },
      medium: { reads: 3, parallax: 0, size: 1024 },
      high: { reads: 3, parallax, size: 2048 },
    },
  };
}
export const surfaces = Object.fromEntries(
  ids.map((id) => [id, definition(id)]),
) as Record<Surface, ReturnType<typeof definition>>;
export function cost(tier: Grade) {
  const { size, reads } = surfaces.limestone.tiers[tier];
  return Math.ceil(((size * size * 4 * 4) / 3) * reads);
}
export function fit(tier: Grade, free: number): Grade {
  if (tier === "high" && cost(tier) > free) tier = "medium";
  if (tier === "medium" && cost(tier) > free) tier = "low";
  return tier;
}
