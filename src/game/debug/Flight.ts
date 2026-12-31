import type { FreeCamera } from "@babylonjs/core";
import type { Heightfield } from "../../sim/height";
export class Flight {
  active = false;
  result = "";
  private start = 0;
  private last = 0;
  private samples: number[] = [];
  begin() {
    this.active = true;
    this.result = "";
    this.start = this.last = 0;
    this.samples.length = 0;
  }
  step(camera: FreeCamera, h: Heightfield, now = performance.now()) {
    if (!this.start) this.start = this.last = now;
    const dt = now - this.last;
    this.last = now;
    if (dt > 0) this.samples.push(dt);
    const t = Math.min(1, (now - this.start) / 30000);
    const x = 80 * Math.sin(t * Math.PI * 2),
      z = -246 + 480 * t;
    camera.position.set(x, Math.max(h.at(x, z) + 12, 162 + 80 * t), z);
    camera.rotation.set(
      0.22 + 0.2 * Math.sin(t * Math.PI),
      -0.46 * Math.sin(t * Math.PI * 2),
      0,
    );
    if (t >= 1) {
      this.active = false;
      this.samples.sort((a, b) => a - b);
      this.result =
        "Flight " +
        this.samples.length +
        " frames · " +
        [50, 95, 99]
          .map(
            (p) =>
              "p" +
              p +
              " " +
              this.samples[
                Math.ceil((this.samples.length * p) / 100) - 1
              ].toFixed(1),
          )
          .join(" / ") +
        " ms";
    }
  }
}
