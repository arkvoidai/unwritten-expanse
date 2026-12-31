export interface Entry {
  id: string;
  path: string;
  type: string;
  license: string;
  author: string;
  sourceURL: string;
  attribution: string;
  size: number;
  hash: string;
}
export function validateManifest(rows: Entry[]) {
  const ids = new Set(),
    paths = new Set();
  for (const a of rows) {
    if (
      ![a.id, a.path, a.type, a.license, a.author, a.sourceURL].every(
        (x) => typeof x === "string" && x.trim(),
      ) ||
      typeof a.attribution !== "string" ||
      !/^https?:/.test(a.sourceURL) ||
      !Number.isSafeInteger(a.size) ||
      a.size < 0 ||
      !/^[a-f0-9]{64}$/.test(a.hash) ||
      ids.has(a.id) ||
      paths.has(a.path) ||
      a.path.includes("..")
    )
      throw Error("Invalid asset " + a.id);
    ids.add(a.id);
    paths.add(a.path);
  }
  return rows;
}
