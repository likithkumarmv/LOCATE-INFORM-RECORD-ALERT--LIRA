import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { damagedScan } from "../fixtures/damaged-scans.js";
import { LocalExtractor } from "../packages/evidence/importer.js";

const extractor = new LocalExtractor();
const rows = [];
for (let index = 0; index < 20; index++) {
  for (const erased of [false, true]) {
    const parcel = (42 + index) + "/2A";
    const result = await extractor.extract(await damagedScan(parcel, erased), "png", "damage-" + index);
    const candidates = result.candidates;
    rows.push({ parcel, erased,
      exactParcel: candidates.some(row => row.fieldCode === "PARCEL" && row.original === parcel),
      ambiguousParcel: candidates.some(row => row.fieldCode === "PARCEL" && row.original !== parcel),
      exactExtent: candidates.some(row => row.fieldCode === "EXTENT" && row.original === "2 acres"),
      exactVillage: candidates.some(row => row.fieldCode === "VILLAGE" && row.original === "DEMO") });
  }
}
const faded = rows.filter(row => !row.erased);
const erased = rows.filter(row => row.erased);
const report = {
  fixture: "Faded printed labels with uneven lighting, plus a control with the parcel value erased",
  faded: { documents: faded.length, exactParcel: faded.filter(row => row.exactParcel).length,
    exactExtent: faded.filter(row => row.exactExtent).length, exactVillage: faded.filter(row => row.exactVillage).length },
  erased: { documents: erased.length, withheldParcel: erased.filter(row => !row.exactParcel && !row.ambiguousParcel).length,
    exactExtent: erased.filter(row => row.exactExtent).length },
  rows,
};
await mkdir("artifacts/benchmark", { recursive: true });
await writeFile("artifacts/benchmark/damaged-scans.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify({ faded: report.faded, erased: report.erased }));
assert.equal(report.erased.withheldParcel, erased.length);
assert(report.faded.exactParcel > 0 && report.faded.exactExtent >= 18 && report.faded.exactVillage >= 18);
