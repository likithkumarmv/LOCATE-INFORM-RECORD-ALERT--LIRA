import type { Reader } from "../../packages/firebase/store.js";
import type { CaseRecord } from "../../packages/contracts/model.js";
import { digest } from "./integrity.js";
import { casePath } from "./core.js";
import { block } from "../../packages/contracts/errors.js";

/** Bind artifacts to evidence rather than a resettable UI baseline or changing workflow counters. */
export async function evidenceBinding(reader: Reader, org: string, row: CaseRecord) {
  const base = casePath(org, row.id);
  const records = await Promise.all(["v2/profile", "v2/spatial", "v2/filing", "v2/price", "heirs/family", "heirs/rules"].map(path => reader.get(base + "/" + path)));
  const collections = await Promise.all(["documents", "persons", "holds", "flags", "freezes"].map(path => reader.list<{ id: string }>(base + "/" + path, { limit: 1000 })));
  if (collections.some(rows => rows.length >= 1000)) throw block("EVIDENCE_REVIEW_LIMIT_REACHED");
  return digest({ material: row.material, records: records.map(value => value ?? null), collections: collections.map(rows => [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)))) });
}
