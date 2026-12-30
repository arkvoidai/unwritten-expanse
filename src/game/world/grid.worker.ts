import { Water } from "../../sim/water";
import { populate } from "../../sim/ecology";
import { Heightfield } from "../../sim/height";
import { decode } from "../../sim/height";
async function read(base: string, name: string) {
  const res = await fetch(base + name + ".bin");
  if (!res.ok) throw Error("Survey missing: " + name);
  const stream = res.body!.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
self.onmessage = async ({ data: base }) => {
  const [{ n }, height, masks, channel, hydro, karst] = await Promise.all([
    fetch(base + "manifest.json").then((r) => r.json()),
    read(base, "height"),
    read(base, "masks"),
    read(base, "channel"),
    read(base, "water"),
    read(base, "karst"),
  ]);
  const field = decode(height, masks, n);
  const h = new Heightfield(field.data, field.maps);
  const water = new Water(
    JSON.parse(new TextDecoder().decode(channel)),
    (x, z) => h.at(x, z),
  );
  const survey = {
    karst,
    channel,
    hydro,
    ...field,
    ...populate(h, 7543, 620, water),
  };
  self.postMessage(survey, {
    transfer: Object.values(survey).map((v) => v.buffer),
  });
};
