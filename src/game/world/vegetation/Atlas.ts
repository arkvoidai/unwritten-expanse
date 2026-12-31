import { surfaceURL } from "../../materials/library";
import { slicer } from "../../slice";
import { DynamicTexture, Scene, Texture } from "@babylonjs/core";
import { random } from "../../../sim/height";
import { heights } from "../../../sim/ecology";
import { tree, widths } from "../../../sim/botany";
export async function atlas(scene: Scene) {
  const texture = new DynamicTexture(
    "canopy",
    2048,
    scene,
    true,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  const c = texture.getContext() as unknown as CanvasRenderingContext2D,
    r = random(124);
  const pause = slicer();
  function tile(i: number) {
    c.restore();
    c.save();
    c.translate((i % 8) * 256, (i >> 3) * 256);
    c.beginPath();
    c.rect(0, 0, 256, 256);
    c.clip();
  }
  function line(
    x: number,
    y: number,
    a: number,
    b: number,
    w: number,
    color: string,
  ) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  function leaf(
    x: number,
    y: number,
    w: number,
    h: number,
    a: number,
    color: string,
  ) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, a, 0, Math.PI * 2);
    c.fill();
  }
  for (const i of [0, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]) {
    await pause();
    tile(i);
    c.fillStyle = [
      "#705441",
      "",
      "",
      "",
      "#869353",
      "#4b592c",
      "#717c35",
      "#7a8247",
      "#975",
      "#f9f5dc",
      "#f2d789",
      "#baa4cf",
      "#778748",
      "#95856a",
      "#657047",
    ][i];
    c.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 1200; j++) {
      const x = r() * 256,
        y = r() * 256;
      line(
        x,
        y,
        x + 6 * r() - 3,
        y + 5 + r() * (i === 0 ? 98 : 30),
        r() * 6,
        r() < 0.6 ? "#18191330" : "#ffefc12a",
      );
      if (i === 0 && r() < 0.08) leaf(x, y, 4 * r(), 7 * r(), r(), "#aab09972");
    }
  }
  const silhouettes = new Image();
  silhouettes.src = surfaceURL("fronds.png");
  await silhouettes.decode();
  for (const [index, row] of [
    [15, 2],
    [14, 5],
  ]) {
    tile(index);
    c.clearRect(0, 0, 256, 256);
    c.drawImage(silhouettes, 0, row * 256, 256, 256, 0, 0, 256, 256);
  }
  for (const i of [1, 2, 3, 16, 17]) {
    await pause();
    tile(i);
    const fir = i === 1;
    const palette = fir
      ? ["#2b4735", "#445b3f", "#55684a", "#293d31"]
      : i === 3
        ? ["#84924b", "#718740", "#547339"]
        : ["#596930", "#455531", "#7d8c41", "#68783e"];
    for (let j = 0; j < (fir ? 10 : 8); j++) {
      const x = 18 + 220 * r(),
        y = 21 + r() * 95;
      line(128, 250, x, y, 3, "#655937");
      for (let q = 0; q < (fir ? 115 : 38); q++) {
        const t = r(),
          a = 128 + (x - 128) * t,
          b = 250 + (y - 250) * t,
          sign = q % 2 ? 1 : -1;
        const len =
          (fir ? 23 : i === 3 ? 32 : 14) * (0.55 + 0.64 * r()) * (1 - 0.56 * t);
        if (i === 16 || i === 17) {
          c.save();
          c.translate(a + sign * 0.78 * len, b - 0.63 * len);
          c.rotate(sign * 0.94 + r() * 0.37);
          c.drawImage(
            silhouettes,
            0,
            0,
            256,
            256,
            -len,
            -len,
            2 * len,
            2 * len,
          );
          c.restore();
          continue;
        }
        leaf(
          a + sign * 0.78 * len,
          b + (i === 3 ? 0.6 : -0.63) * len,
          fir ? 2 : i === 3 ? 4 : len * 0.66,
          len,
          sign * (i === 3 ? -0.89 : 0.94) + r() * 0.37,
          palette[Math.floor(r() * palette.length)],
        );
      }
    }
  }
  for (const [i, name] of ["bark", "needle", "leaf", "bamboo"].entries()) {
    const file = __ASSETS__.find((f) =>
      f.includes("/vegetation/" + name + "."),
    );
    if (file) {
      const img = new Image();
      img.src = file;
      await img.decode();
      await pause();
      tile(i);
      c.clearRect(0, 0, 256, 256);
      c.drawImage(img, 0, 0, 256, 256);
    }
  }
  const sprites = document.createElement("canvas");
  sprites.width = 1024;
  sprites.height = 256;
  sprites.getContext("2d")!.drawImage(c.canvas, 0, 0);
  // Project the same branch vertices into eight orthographic views per species.
  for (let k = 0; k < 5; k++) {
    const shape = tree(k, 1, 1),
      p = shape.positions;
    for (let a = 0; a < 8; a++) {
      await pause();
      tile(24 + 8 * k + a);
      const angle = (a * Math.PI) / 4,
        cx = Math.cos(angle),
        cz = Math.sin(angle);
      const x = (j: number) =>
        128 + (242 * (cx * p[j] + cz * p[j + 2])) / widths[k];
      const y = (j: number) => 248 - (238 * p[j + 1]) / (heights[k] * 1.26);
      const order = [];
      for (let j = 0; j < p.length;) {
        const index = Math.floor(shape.uvs[(2 * j) / 3] * 8);
        if (index === 0 || index === 4) {
          line(
            x(j),
            y(j),
            x(j + 3),
            y(j + 3),
            p[j + 1] < 1 ? 6 : 2,
            index ? "#73864a" : "#574b3e",
          );
          j += 30;
        } else {
          order.push(j);
          j += 12;
        }
      }
      order.sort((a, b) => cz * (p[b] - p[a]) - cx * (p[b + 2] - p[a + 2]));
      for (const j of order) {
        const w = Math.max(13, Math.abs(x(j) - x(j + 3))),
          h = Math.abs(y(j) - y(j + 6));
        c.drawImage(
          sprites,
          (k === 2 ? 2 : k === 3 ? 3 : 1) * 256,
          0,
          256,
          256,
          (x(j) + x(j + 3) - w) * 0.5,
          y(j + 6),
          w,
          h,
        );
      }
    }
  }
  c.restore();
  texture.hasAlpha = true;
  texture.update(true);
  return texture;
}
