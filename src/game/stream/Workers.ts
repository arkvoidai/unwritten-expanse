import { payload, row, plant, type Payload } from "../../sim/patch";
import type { Cell } from "../../sim/reach";
type Request = { cell: Cell; done: (a: Payload) => void };
export class Workers {
  private free: Worker[] = [];
  private backlog: Request[] = [];
  private running = 0;
  private fallback?: { task: Request; data: Payload; j: number };
  constructor(private field: Uint16Array) {
    for (
      let i = 0;
      i < Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
      i++
    ) {
      try {
        const w = new Worker(new URL("./tile.worker.ts", import.meta.url), {
          type: "module",
        });
        // A module can fail before its first job, especially on a cached revisit.
        w.onerror = (e) => {
          e.preventDefault();
          this.free = this.free.filter((worker) => worker !== w);
          w.terminate();
        };
        const grid = field.slice();
        w.postMessage({ grid }, [grid.buffer]);
        this.free.push(w);
      } catch {
        break;
      }
    }
  }
  submit(task: Request) {
    this.backlog.push(task);
    this.pump();
  }
  cancel(id: number) {
    this.backlog = this.backlog.filter((t) => t.cell.id !== id);
  }
  private pump() {
    while (this.free.length && this.backlog.length) {
      const w = this.free.pop()!,
        task = this.backlog.shift()!;
      this.running++;
      const fail = () => {
        this.running--;
        w.terminate();
        this.backlog.unshift(task);
        this.pump();
      };
      const timeout = setTimeout(fail, 5000);
      w.onmessage = (e) => {
        clearTimeout(timeout);
        w.onmessage = null;
        w.onerror = null;
        this.running--;
        this.free.push(w);
        task.done(e.data);
        this.pump();
      };
      w.onerror = (e) => {
        e.preventDefault();
        clearTimeout(timeout);
        fail();
      };
      try {
        w.postMessage({ cell: task.cell });
      } catch {
        clearTimeout(timeout);
        fail();
      }
    }
  }
  step() {
    if (this.running || this.free.length) return;
    if (!this.fallback && this.backlog.length)
      this.fallback = { task: this.backlog.shift()!, data: payload(), j: 0 };
    const f = this.fallback;
    if (!f) return;
    const { cell, done } = f.task;
    for (let i = 0; i < 4 && f.j < 33; i++)
      row(f.data, this.field, cell.x, cell.z, f.j++, 8);
    if (f.j === 33) {
      plant(f.data, cell);
      done(f.data);
      this.fallback = undefined;
    }
  }
}
