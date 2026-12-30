import { clamp } from "./height";
export const rad = Math.PI / 180;
export function solar(hour: number, day: number, latitude = 30) {
  const declination = 23.44 * rad * Math.sin((2 * Math.PI * (day - 81)) / 365);
  const h = (hour - 12) * 15 * rad,
    lat = latitude * rad,
    c = Math.cos(declination),
    s = Math.sin(declination);
  const east = -c * Math.sin(h),
    north = s * Math.cos(lat) - c * Math.cos(h) * Math.sin(lat);
  const up = s * Math.sin(lat) + c * Math.cos(h) * Math.cos(lat);
  return {
    east,
    north,
    up,
    elevation: Math.asin(clamp(up, -1, 1)) / rad,
    azimuth: (Math.atan2(east, north) / rad + 360) % 360,
  };
}
export function sunlight(up: number, haze: number) {
  // Kasten-Young optical path relative to the zenith.
  const degrees = (Math.asin(clamp(up)) * 1) / rad;
  const mass = 1 / (Math.max(up, 0) + 0.50572 * (degrees + 6.07995) ** -1.6364);
  const extinction = (beta: number) => Math.exp(-mass * (beta + 0.027 * haze));
  return { r: extinction(0.035), g: extinction(0.083), b: extinction(0.184) };
}
export function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
