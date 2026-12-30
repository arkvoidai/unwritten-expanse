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
  const [{ n }, height, masks] = await Promise.all([
    fetch(base + "manifest.json").then((r) => r.json()),
    read(base, "height"),
    read(base, "masks"),
  ]);
  const field = decode(height, masks, n);
  const survey = {
    ...field,
    ...populate(new Heightfield(field.data, field.maps)),
  };
  self.postMessage(survey, {
    transfer: Object.values(survey).map((v) => v.buffer),
  });
};
