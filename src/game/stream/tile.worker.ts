import { payload, row, plant } from "../../sim/patch";
let grid: Uint16Array;
self.onmessage = ({ data }) => {
  if (data.grid) {
    grid = data.grid;
    return;
  }
  const a = payload(),
    c = data.cell;
  for (let j = 0; j < 33; j++) row(a, grid, c.x, c.z, j, 8);
  plant(a, c);
  self.postMessage(a, {
    transfer: [a.p.buffer, a.n.buffer, a.c.buffer, a.trees.buffer],
  });
};
