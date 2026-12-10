import type { Candidate, Goal, SourceInput, SourceKind } from "../packages/contracts/model.js";
import { locality } from "../packs/karnataka.js";

const fixtureCatalog = {
  "rtc-clean-v1": ["RTC", "42/2", "1 acre 20 guntas"],
  "rtc-deceased-holder-v1": ["RTC", "42/2", "1 acre 20 guntas"],
  "mutation-clean-v1": ["MUTATION", "42/2", "1.5 acre"],
  "mutation-conflict-v1": ["MUTATION", "42/2A", "1 acre 16 guntas"],
  "relationship-v1": ["RELATIONSHIP"],
  "deed-v1": ["DEED", "42/2", "1.5 acre"],
  "encumbrance-v1": ["ENCUMBRANCE"],
  "sketch-v1": ["SKETCH", "42/2"],
  "notice-v1": ["NOTICE"],
  "official-status-v1": ["OFFICIAL_STATUS"],
  "stale-rtc-v1": ["RTC", "42/2", "1.5 acre"],
} as const satisfies Record<string, readonly [SourceKind, string?, string?]>;
export type FixtureId = keyof typeof fixtureCatalog;
export const fixtureIds = Object.keys(fixtureCatalog);

export function fixtureSource(id: string, day: string, sourceId: string): { input: SourceInput; candidates: Candidate[] } | undefined {
  if (!Object.hasOwn(fixtureCatalog, id)) return undefined;
  const [kind, parcel, area] = fixtureCatalog[id as FixtureId];
  const issuedOn = id === "stale-rtc-v1" ? "2022-01-04" : day;
  const kannadaDate = new Intl.DateTimeFormat("kn-IN", { dateStyle: "long", numberingSystem: "knda", timeZone: "UTC" });
  const input: SourceInput = { kind, issuer: "ಕಾಲ್ಪನಿಕ ಮಾದರಿ ಕಚೇರಿ / Fictional Record Desk",
    issuedOn, dateText: id === "notice-v1" ? kannadaDate.format(new Date(issuedOn + "T00:00:00.000Z")) + " / " + issuedOn : issuedOn, version: "1", reference: id };
  const candidates: Candidate[] = [];
  if (parcel) candidates.push({ fieldCode: "PARCEL", original: parcel, pointer: { sourceId, pageIndex: 0, field: "survey-number" } });
  if (area) candidates.push({ fieldCode: "EXTENT", original: area, pointer: { sourceId, pageIndex: 0, field: "extent" } });
  if (kind === "RTC") candidates.push({ fieldCode: "HOLDER",
    original: id === "rtc-deceased-holder-v1" ? "ಮೃತ ಕಾಲ್ಪನಿಕ ಖಾತೆದಾರ" : "ದಾಖಲಿತ ಕಾಲ್ಪನಿಕ ಖಾತೆದಾರ",
    pointer: { sourceId, pageIndex: 0, field: "recorded-holder" } });
  if (kind === "RELATIONSHIP") candidates.push({ fieldCode: "RELATIONSHIP", original: "Declared adult child (fictional)", pointer: { sourceId, pageIndex: 0, field: "declared-relationship" } });
  return { input, candidates };
}
export const syntheticCorpus = Array.from({ length: 30 }, (_, index) => {
  const group = Math.floor(index / 3);
  const scenarios = ["clean", "parcel-conflict", "no-source", "stale-source", "missing-comparables",
    "unsafe-channel", "cloud-disabled", "closed-pack", "revocation", "receipt-replay"] as const;
  return {
    id: "synthetic-" + String(index + 1).padStart(2, "0"), scenario: scenarios[group]!,
    goal: (["inherit", "sell", "borrow"] as Goal[])[index % 3]!, locality: group === 7 ? "ka-closed" : locality,
    locale: index % 3 === 0 || group === 5 ? "kn" as const : "en" as const, noPhone: index < 6 || group === 5,
  };
});

