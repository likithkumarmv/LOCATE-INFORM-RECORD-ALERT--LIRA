import type { Fact, Goal, Material, Pack, Question, ReviewInput, Source } from "../contracts/model.js";
import { digits, normalize, parseArea } from "./exact.js";

export const day = (time: string) => time.slice(0, 10);
export const dateIsReal = (value: string) => {
  const parsed = new Date(value + "T00:00:00.000Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed.getTime()) && day(parsed.toISOString()) === value;
};
export function ageDays(from: string, now: string) {
  return (Date.parse(day(now)) - Date.parse(day(from))) / 86_400_000;
}
export function packCurrent(pack: Pack | undefined, now: string): pack is Pack {
  return !!pack && pack.publisher !== pack.reviewer && pack.validFrom <= day(now) && day(now) <= pack.validUntil && pack.checkedOn <= day(now);
}
export function sourceCurrent(source: Source, pack: Pack, now: string) {
  const age = ageDays(source.issuedOn, now);
  const checkedAge = ageDays(source.checkedAt, now);
  return age >= 0 && age <= pack.sourceMaxDays && checkedAge >= 0 && checkedAge <= pack.sourceMaxDays;
}
export const questionFor: Record<Goal, Question> = {
  inherit: "ASK_REVENUE_REQUIREMENTS", sell: "ASK_SURVEY_REQUIREMENTS", borrow: "ASK_LENDER_REQUIREMENTS",
};

export function checkPointer(input: ReviewInput, source: Source) {
  const pointer = input.pointer;
  if (pointer.pageIndex >= source.pages || (!pointer.field && !pointer.bounds)) return false;
  if (!pointer.bounds) return true;
  const [x, y, width, height] = pointer.bounds;
  return x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= 1 && y + height <= 1;
}
export function reviewFact(input: ReviewInput, reviewer: string, id: string, now: string): Fact {
  const row: Fact = { ...input, reviewer, id, checkedAt: now, reason: input.state };
  if (input.state !== "CONFIRMED_FROM_SOURCE") return row;
  const text = normalize(input.original);
  if (input.fieldCode === "EXTENT") {
    const area = parseArea(text);
    if (!area || area.n <= 0n) return { ...row, state: "UNRESOLVED", reason: "UNKNOWN_AREA_UNIT" };
    return { ...row, value: { type: "AREA", canonical: area.encode(), unit: "ACRE" } };
  }
  if (input.fieldCode === "PARCEL") {
    // Remove layout spaces around dividers or a suffix, while preserving digits and letters.
    const parcel = digits(text).toUpperCase().replace(/\s*[/／]\s*/g, "/").replace(/(\d)[ \t]+(?=[A-Z](?:\/|$))/g, "$1");
    if (!/^\d+[A-Z]?(?:\/\d+[A-Z]?){0,3}$/.test(parcel)) return { ...row, state: "UNRESOLVED", reason: "PARCEL_FORMAT_UNCLEAR" };
    return { ...row, value: { type: "PARCEL", canonical: parcel } };
  }
  return { ...row, value: { type: "TEXT", canonical: text } };
}

export function findings(material: Material) {
  const groups = ["PARCEL", "EXTENT", "VILLAGE", "BOUNDARY"] as const;
  return groups.flatMap(fieldCode => {
    const evidence = material.facts.filter(fact => fact.fieldCode === fieldCode && fact.state !== "REJECTED" && fact.state !== "DECLARED_ONLY");
    const unresolved = evidence.some(fact => !fact.value);
    const differs = new Set(evidence.flatMap(fact => fact.value ? [fact.value.canonical] : [])).size > 1;
    if (!differs && !unresolved) return [];
    return [{
      findingId: [fieldCode, ...evidence.map(fact => fact.id).sort()].join("."),
      fieldCode, state: "UNRESOLVED" as const, reason: differs ? `${fieldCode}_MISMATCH` : `${fieldCode}_UNRESOLVED`,
      blocking: true, sources: evidence.map(fact => ({ original: fact.original, pointer: fact.pointer, reason: fact.reason })),
    }];
  });
}

export function checklist(material: Material, pack: Pack | undefined, now: string) {
  const { input, facts, sources } = material;
  const active = packCurrent(pack, now) && pack.version === material.packVersion ? pack : undefined;
  const questionCode = questionFor[input.goal];
  const base = { goal: input.goal, questionCode, checkedAt: now, packVersion: active?.version ?? null };
  if (!active) return { ...base, readiness: "QUESTIONS_ONLY", items: [{ code: "PACK_UNAVAILABLE", state: "UNKNOWN", sourceIds: [] as string[] }] };
  const required = {
    inherit: ["RTC", "MUTATION", "RELATIONSHIP"],
    sell: ["RTC", "DEED", "ENCUMBRANCE", "SKETCH"],
    borrow: ["RTC", "ENCUMBRANCE"],
  } as const;
  const kinds = [...new Set([...required[input.goal], ...(active.extraEvidence?.[input.goal] ?? [])])];
  const items = kinds.map(kind => {
    const matching = sources.filter(source => source.kind === kind);
    return { code: `SOURCE_${kind}`, state: matching.some(source => sourceCurrent(source, active, now)) ? "AVAILABLE" : matching.length ? "STALE" : "MISSING", sourceIds: matching.map(source => source.id) };
  });
  const currentRtcIds = new Set(sources.filter(source => source.kind === "RTC" && sourceCurrent(source, active, now)).map(source => source.id));
  for (const field of ["PARCEL", "EXTENT"] as const) {
    const linked = facts.filter(fact => fact.fieldCode === field && fact.state === "CONFIRMED_FROM_SOURCE");
    // A current field under review already has a finding. A second missing-field item would duplicate that action.
    const reviewedOrUnresolved = facts.some(fact => fact.fieldCode === field && currentRtcIds.has(fact.pointer.sourceId) &&
      (fact.state === "CONFIRMED_FROM_SOURCE" || fact.state === "UNRESOLVED"));
    if (!reviewedOrUnresolved) items.push({ code: `REVIEW_${field}`, state: "MISSING", sourceIds: linked.map(fact => fact.pointer.sourceId) });
  }
  const comparisons = findings(material);
  for (const finding of comparisons) items.push({ code: finding.reason, state: finding.reason.endsWith("_MISMATCH") ? "CONFLICT" : "UNRESOLVED",
    sourceIds: finding.sources.map(source => source.pointer.sourceId) });
  if (input.goal === "inherit") {
    items.push({ code: "UNKNOWN_HEIRS_REMAIN_UNRESOLVED", state: "UNKNOWN", sourceIds: [] });
    const declaration = facts.filter(fact => fact.fieldCode === "RELATIONSHIP" && fact.state === "DECLARED_ONLY");
    if (declaration.length) items.push({ code: "DECLARED_RELATIONSHIP", state: "DECLARED", sourceIds: declaration.map(fact => fact.pointer.sourceId) });
  }
  const namedLender = active.lender?.code === input.lenderCode && active.lender && active.lender.validUntil >= day(now) ? active.lender : undefined;
  if (input.goal === "borrow" && !namedLender) items.push({ code: "ASK_LENDER_FOR_CURRENT_CHECKLIST", state: "UNKNOWN", sourceIds: [] });
  const readiness = comparisons.length ? "REVIEW_REQUIRED" :
    items.some(item => item.state === "MISSING" || item.state === "STALE") ? "SOURCE_UNAVAILABLE" :
    input.goal === "borrow" ? namedLender ? "READY_FOR_LENDER_ENQUIRY" : "AWAITING_LENDER" :
    input.goal === "sell" ? "READY_FOR_TITLE_AND_SURVEY_ENQUIRY" : "READY_FOR_REVENUE_ENQUIRY";
  return { ...base, readiness, items, ...(input.goal === "borrow" && namedLender ? { lender: namedLender } : {}) };
}

export function stageFor(material: Material, pack: Pack | undefined, now: string) {
  const readiness = checklist(material, pack, now).readiness;
  if (readiness === "REVIEW_REQUIRED") return "SPECIALIST_ROUTE";
  if (readiness.startsWith("READY_")) return "CHECKLIST_READY";
  if (!material.sources.length || readiness === "QUESTIONS_ONLY") return "NEEDS_SOURCE";
  return "EVIDENCE_REVIEW";
}

