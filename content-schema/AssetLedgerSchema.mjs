const filled = (v) => typeof v === "string" && !!v.trim();
const date = (v) =>
  filled(v) &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().startsWith(v) &&
  Date.parse(v) <= Date.now();
const required = (ok, msg) => {
  if (!ok) throw Error(msg);
};
export const AssetLedgerSchema = {
  parse(entries) {
    required(Array.isArray(entries), "Expected ledger array");
    const paths = new Set(),
      ids = new Set();
    for (const a of entries) {
      const check = (v, s) => required(v, (a?.path ?? "?") + " — " + s);
      check(
        a &&
          ["id", "path", "kind", "author", "budgetClass", "notes"].every((k) =>
            filled(a[k]),
          ),
        "metadata",
      );
      check(!ids.has(a.id) && !paths.has(a.path), "duplicate id/path");
      ids.add(a.id);
      paths.add(a.path);
      check(
        /^(public|assets)\//.test(a.path) &&
          !/[\\?#%]/.test(a.path) &&
          a.path.split("/").every((v) => v && v !== "." && v !== ".."),
        "canonical path",
      );
      check(
        /^L[0-4]$/.test(a.maturityLevel) &&
          [
            "procedural",
            "handmade",
            "licensed",
            "ai-generated",
            "commissioned",
          ].includes(a.source),
        "level/source",
      );
      check(
        Array.isArray(a.usage) && a.usage.length && a.usage.every(filled),
        "usage",
      );
      check(
        a.polycount === undefined ||
          (Number.isInteger(a.polycount) && a.polycount >= 0),
        "polycount",
      );
      check(
        a.textureSizes === undefined ||
          (Array.isArray(a.textureSizes) &&
            a.textureSizes.every(
              (t) =>
                Array.isArray(t) &&
                t.length === 2 &&
                t.every((d) => Number.isInteger(d) && d > 0),
            )),
        "textureSizes",
      );
      const l = a.licence;
      check(
        l &&
          filled(l.name) &&
          filled(l.url) &&
          /^https?:$/.test(new URL(l.url).protocol) &&
          [
            "commercialUseAllowed",
            "attributionRequired",
            "redistributionAllowed",
          ].every((k) => typeof l[k] === "boolean"),
        "licence",
      );
      const verified =
        filled(l.verifiedBy) &&
        !/unverified|unknown|pending|tbd/i.test(l.verifiedBy + " " + l.name) &&
        date(l.verifiedOn);
      check(
        verified || (l.verifiedBy === "UNVERIFIED" && l.verifiedOn === null),
        "verification record",
      );
      const ship = a.path.startsWith("public/") || a.maturityLevel >= "L3";
      if (ship) {
        check(
          l.commercialUseAllowed && l.redistributionAllowed,
          "rights for web distribution",
        );
        check(
          verified ||
            (a.source === "procedural" &&
              a.maturityLevel < "L3" &&
              ([
                "public/assets/manifest.json",
                "public/assets/credits.txt",
              ].includes(a.path) ||
                /^public\/world\/(?:(?:height|masks|folds|grove|drainage|channel|karst|water|rivers|reach)\.bin|manifest\.json|views\.png|fronds\.png|surfaces\.json|(?:colour|orm|relief)(?:1024|2048)\.webp|colour(?:1024|2048)\.ktx2)$/.test(
                  a.path,
                )) &&
              a.author === "The Unwritten Expanse project"),
          "unverified licence",
        );
        if (l.attributionRequired) check(filled(a.credit), "missing credit");
      }
      if (a.kind === "concept" || a.path.startsWith("assets/concept/"))
        check(
          a.maturityLevel === "L0" &&
            a.path.startsWith("assets/concept/") &&
            a.kind === "concept",
          "concept quarantine",
        );
      if (a.source === "ai-generated") {
        check(filled(a.tool) && filled(a.prompt), "AI provenance");
        if (ship)
          check(
            filled(a.humanReview?.reviewer) &&
              date(a.humanReview.date) &&
              a.humanReview.approved === true,
            "AI review",
          );
      }
      if (a.maturityLevel === "L4")
        check(
          filled(a.screenshot) && filled(a.budgetReport),
          "in-game evidence",
        );
    }
    return entries;
  },
};
