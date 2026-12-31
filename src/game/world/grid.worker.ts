import { expand } from "../../sim/survey";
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
  const rocks = read(base, "karst");
  const [{ n }, height, drainage, channel, hydro] = await Promise.all([
    fetch(base + "manifest.json").then((r) => r.json()),
    read(base, "folds"),
    read(base, "drainage"),
    read(base, "channel"),
    read(base, "water"),
  ]);
  self.postMessage(38);
  const masks = expand(height, drainage, n);
  const field = decode(height, masks, n);
  const h = new Heightfield(field.data, field.maps);
  const water = new Water(
    JSON.parse(new TextDecoder().decode(channel)),
    (x, z) => h.at(x, z),
  );
  const survey = {
    channel,
    hydro,
    ...field,
    ...populate(h, 7543, 620, water),
  };
  self.postMessage(49);
  const karst = await rocks;
  self.postMessage(
    { ...survey, karst },
    {
      transfer: [karst.buffer, ...Object.values(survey).map((v) => v.buffer)],
    },
  );
};
