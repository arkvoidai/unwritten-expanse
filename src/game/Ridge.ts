import { clamp, spawn } from "../sim/height";
import type { CharacterController } from "../sim/motion";
import marks from "../../world/landmarks.json";

// A depth sweep of the survey, with a silhouette buffer for each screen column.
// No GPU context, image downloads or Babylon dependency on this path.
export function landscape(canvas: HTMLCanvasElement, p: CharacterController) {
  const c = canvas.getContext("2d")!;
  const buffer = document.createElement("canvas"),
    ctx = buffer.getContext("2d")!;
  let pixels: ImageData, edge: Int32Array;
  const towers = marks
    .filter((m) => m.radius)
    .map((m) => ({ ...m, y: p.ground(m.x, m.z) }));
  const hash = (x: number, z: number) => {
    let k = Math.imul(Math.floor(x), 71327) ^ Math.imul(Math.floor(z), 17107);
    k = Math.imul(k ^ (k >>> 13), 982451653);
    return (k >>> 0) / 4294967296;
  };
  let phase = 0,
    last = 0,
    lx = NaN,
    ly = NaN,
    lz = NaN,
    angle = NaN,
    tilt = NaN;
  return (yaw: number, pitch: number, ms: number) => {
    const h = Math.min(520, innerHeight),
      w = Math.max(1, Math.round((h * innerWidth) / innerHeight));
    if (
      pixels &&
      canvas.width === w &&
      canvas.height === h &&
      lx === p.x &&
      ly === p.y &&
      lz === p.z &&
      angle === yaw &&
      tilt === pitch &&
      ms - last < 1000
    )
      return;
    lx = p.x;
    ly = p.y;
    lz = p.z;
    angle = yaw;
    tilt = pitch;
    if (!pixels || canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      buffer.width = Math.min(600, w);
      buffer.height = Math.round((buffer.width * h) / w);
      pixels = ctx.createImageData(buffer.width, buffer.height);
      edge = new Int32Array(buffer.width);
    }
    const W = pixels.width,
      H = pixels.height,
      a = pixels.data;
    edge.fill(H);
    a.fill(0);
    const s = Math.sin(yaw),
      co = Math.cos(yaw),
      horizon = 0.5 - Math.tan(pitch) * 0.91;
    const x0 = p.x - 3.5 * s + 0.29 * co,
      z0 = p.z - 3.5 * co - 0.29 * s;
    const eye = Math.max(
      p.y + 1.26 + 3.5 * Math.sin(pitch),
      p.ground(x0, z0) + 0.4,
    );
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#839eb8");
    sky.addColorStop(clamp(horizon, 0.05, 0.95), "#f5e4d2");
    sky.addColorStop(1, "#a4b5bc");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const sunX = w / 2 - h * Math.sin(0.48 + yaw),
      sunY = h * (horizon - 0.16);
    if (Math.cos(0.48 + yaw) > 0) {
      const glow = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, h * 0.58);
      glow.addColorStop(0, "#fffef2");
      glow.addColorStop(0.035, "#fff8e8");
      glow.addColorStop(0.04, "#fff0cfc4");
      glow.addColorStop(1, "#fbe5cf00");
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    }
    // Near samples follow the trail at centimetre intervals. Increase step
    // with distance so the far hills need only a handful of extra slices.
    for (let d = 0.45; d < 1850; d += 0.046 * d + 0.035) {
      const scale = (0.93 * H) / d,
        step = Math.max(1, Math.min(2, Math.round(d / 220)));
      let prev = 0,
        slope = 0;
      for (let i = 0; i < W; i += step) {
        const off = (i - W * 0.5) / scale,
          x = x0 + s * d + co * off,
          z = z0 + co * d - s * off;
        let y = p.ground(x, z),
          rock = false;
        if (d > 35 && d < 900)
          for (const m of towers) {
            const r = m.radius,
              dx = (m.x - x) / r,
              dz = (m.z - z) / r,
              t = dx * dx + dz * dz;
            if (t < 1.1) {
              const summit =
                m.y +
                m.height *
                  (1 -
                    0.18 * t -
                    0.77 * t ** 5 +
                    0.034 * Math.sin(x * 0.63 + z));
              if (summit > y) {
                rock = true;
                y = summit;
              }
            }
          }
        const side = (slope =
          0.81 * slope +
          0.19 * (i ? clamp(((prev - y) * scale) / step, -1, 1) : 0));
        prev = y;
        const top = Math.max(0, Math.round(horizon * H + (eye - y) * scale));
        if (top >= edge[i]) continue;
        const grain = hash(x * 14, z * 14) - 0.5,
          patch = hash(x * 2, z * 2);
        const mist =
          1 - Math.exp(-d * (0.003 + 0.0025 * clamp((130 - y) / 110)));
        const light =
          (0.86 + 0.33 * side + 0.09 * grain + 0.085 * patch) * (1 - mist);
        const path =
          Math.abs(x - 2 * Math.sin(z / 6)) < 1.38 + 0.27 * patch &&
          Math.abs(z - spawn) < 74;
        const meadow = y < 520 && !rock;
        const pine = meadow && !path && d > 20 && y < 450;
        const r =
          (path ? 149 : pine ? 55 : meadow ? 109 : 147) * light + mist * 203;
        const g =
          (path ? 124 : pine ? 83 : meadow ? 120 : 150) * light + mist * 214;
        const b =
          (path ? 92 : pine ? 71 : meadow ? 73 : 150) * light + mist * 222;
        for (let col = i; col < Math.min(W, i + step); col++) {
          for (let j = top; j < edge[col]; j++) {
            const k = (j * W + col) * 4;
            const v = (hash(col, j) - 0.5) * 19 * (1 - mist);
            a[k] = r + v;
            a[k + 1] = g + v;
            a[k + 2] = b + v;
            a[k + 3] = 255;
          }
          edge[col] = Math.min(top, edge[col]);
        }
      }
    }
    ctx.putImageData(pixels, 0, 0);
    c.drawImage(buffer, 0, 0, w, h);
    phase += Math.min(80, ms - last) * p.speed * 0.0021;
    last = ms;
    const unit = h * 0.26,
      foot = h * (horizon + ((eye - p.y) * 0.93) / 3.5);
    c.save();
    c.translate(w / 2 - h * 0.077, foot);
    c.scale(unit, unit);
    const walk = Math.sin(phase) * clamp(p.speed / 3),
      turn = Math.sin(p.facing - yaw);
    const ellipse = (
      x: number,
      y: number,
      rx: number,
      ry: number,
      color: string,
    ) => {
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, 6.284);
      c.fillStyle = color;
      c.fill();
    };
    ellipse(0, (p.y - p.ground(p.x, p.z)) * 0.98, 0.35, 0.074, "#20292780");
    for (const sign of [-1, 1]) {
      const x = sign * 0.12 + turn * walk * sign * 0.14;
      ellipse(x, -0.15, 0.059, 0.15, "#302e2b");
      ellipse(x, -0.025 + sign * walk * 0.06, 0.07, 0.055, "#1e2022");
    }
    c.translate(0, -Math.abs(walk) * 0.04);
    c.rotate(turn * 0.07);
    const cloth = c.createLinearGradient(-0.34, 0, 0.34, 0);
    [
      "#c2b9a2",
      "#6b716c",
      "#aca997",
      "#858576",
      "#535a57",
      "#828479",
      "#474d4b",
    ].forEach((v, i) => cloth.addColorStop(i / 6, v));
    c.fillStyle = cloth;
    c.beginPath();
    c.moveTo(-0.09, -1.48);
    c.bezierCurveTo(-0.36, -1.46, -0.23, -1.2, -0.385, -0.84);
    c.lineTo(-0.26, -0.79);
    c.lineTo(-0.19, -1.05);
    c.lineTo(-0.32, -0.21);
    c.quadraticCurveTo(0, -0.11, 0.31, -0.21);
    c.lineTo(0.18, -1.05);
    c.lineTo(0.27, -0.79);
    c.lineTo(0.385, -0.84);
    c.bezierCurveTo(0.24, -1.18, 0.35, -1.45, 0.09, -1.48);
    c.closePath();
    c.fill();
    c.fillStyle = "#41342d";
    c.fillRect(-0.204, -1.04, 0.408, 0.094);
    c.fillStyle = "#202825";
    c.fillRect(-0.31, -0.24, 0.613, 0.033);
    c.fillStyle = "#50392a";
    c.fillRect(0.15, -1.025, 0.045, 0.49);
    ellipse(0, -1.566, 0.134, 0.173, "#302925");
    ellipse(0, -1.745, 0.079, 0.074, "#242525");
    ellipse(
      0,
      -1.531,
      0.12,
      0.13,
      Math.cos(p.facing - yaw) < -0.4 ? "#b28c73" : "#202222",
    );
    c.fillStyle = "#493c32";
    c.fillRect(-0.143, -1.702, 0.287, 0.017);
    c.restore();
  };
}
