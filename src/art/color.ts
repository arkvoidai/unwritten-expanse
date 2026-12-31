export const linear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
export const srgb = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
export function luminance(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw Error(hex);
  return [0.2126, 0.7152, 0.0722].reduce(
    (sum, w, i) =>
      sum + w * linear(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255),
    0,
  );
}
export function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
