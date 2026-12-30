import { Heightfield } from "../../sim/height";
const { data } = new Heightfield();
self.postMessage(data, { transfer: [data.buffer] });
