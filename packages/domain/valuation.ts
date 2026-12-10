import type { Material, Pack, Valuation, ValuationBase, ValuationReason } from "../contracts/model.js";
import { Fraction, parseArea } from "./exact.js";
import { ageDays, findings, packCurrent, sourceCurrent } from "./policy.js";

export function rangeCurrent(range: Extract<Valuation, { status: "RANGE" }>, material: Material, pack: Pack | undefined, revision: number, now: string) {
  if (!packCurrent(pack, now) || pack.version !== material.packVersion || range.packVersion !== pack.version ||
    range.reviewedRevision !== revision || range.environment !== "SYNTHETIC" || !pack.synthetic) return false;
  const rtcSources = material.sources.filter(source => source.kind === "RTC" && range.sourceRefs.includes(source.id));
  const oldest = ageDays(range.sampledFrom, now);
  const newest = ageDays(range.sampledTo, now);
  return rtcSources.length > 0 && rtcSources.every(source => sourceCurrent(source, pack, now)) &&
    newest >= 0 && oldest >= newest && oldest <= pack.comparableMaxDays;
}

function quantile(sorted: Fraction[], p: number) {
  const scaled = (sorted.length - 1) * p;
  const index = Math.floor(scaled / 10);
  const remainder = new Fraction(BigInt(scaled % 10), 10n);
  return sorted[index]!.add((sorted[index + 1] ?? sorted[index]!).subtract(sorted[index]!).multiply(remainder));
}

export function evaluate(
  material: Material, pack: Pack | undefined, revision: number, id: string, now: string, allowNumbers: boolean, synthetic: boolean,
): Valuation {
  const base: ValuationBase = {
    id, checkedAt: now, methodVersion: "fixture-comp-v1", packVersion: pack?.version ?? null,
    reviewedRevision: revision, sourceRefs: [], basis: "INDICATIVE_COMPLETED_SALES",
    environment: synthetic ? "SYNTHETIC" : "AUTHORIZED_DESK",
  };
  const abstain = (reason: ValuationReason, nextActionCode: string, sourceRefs: string[] = []): Valuation =>
    ({ ...base, status: "ABSTAINED", reason, nextActionCode, sourceRefs });

  if (!synthetic) return abstain("LIVE_NUMERIC_GATE", "REQUEST_QUALIFIED_APPRAISAL");
  if (!allowNumbers) return abstain("NUMERIC_PAUSED", "REQUEST_QUALIFIED_APPRAISAL");
  if (!packCurrent(pack, now) || pack.version !== material.packVersion) return abstain("PACK_UNAVAILABLE", "VERIFY_CURRENT_REQUIREMENTS");
  const conflicts = findings(material).filter(row => ["PARCEL", "EXTENT", "VILLAGE", "BOUNDARY"].includes(row.fieldCode));
  if (conflicts.length) return abstain("SUBJECT_CONFLICT", "VERIFY_PARCEL_WITH_REVENUE_OFFICE", conflicts.flatMap(row => row.sources.map(source => source.pointer.sourceId)));
  const reviewedRtc = material.facts.filter(fact => fact.state === "CONFIRMED_FROM_SOURCE" && material.sources.some(source =>
    source.id === fact.pointer.sourceId && source.kind === "RTC" && sourceCurrent(source, pack, now)));
  const extent = reviewedRtc.find(fact => fact.fieldCode === "EXTENT" && fact.value);
  const parcel = reviewedRtc.find(fact => fact.fieldCode === "PARCEL" && fact.value);
  const area = extent?.value && Fraction.decode(extent.value.canonical);
  if (!area || !parcel || !extent) return abstain("SUBJECT_UNRESOLVED", "VERIFY_SUBJECT_AREA_AND_PARCEL");
  const subjectRefs = [extent.pointer.sourceId, parcel.pointer.sourceId];
  const reviewed = material.comparables.filter(row => row.state === "INCLUDED");
  const duplicateRefs = new Set(reviewed.filter((row, index) =>
    reviewed.findIndex(other => other.transactionRef.trim().toUpperCase() === row.transactionRef.trim().toUpperCase()) < index)
    .map(row => row.transactionRef.trim().toUpperCase()));
  const eligible = reviewed.flatMap(row => {
    const source = material.sources.find(candidate => candidate.id === row.sourceId && candidate.kind === "SALE_COMPARABLE");
    const age = ageDays(row.completedOn, now);
    const area = parseArea(row.extent);
    const price = /^\d{1,16}$/.test(row.considerationPaise) ? BigInt(row.considerationPaise) : 0n;
    if (!source || row.related || row.saleKind !== "COMPLETED" || row.locality !== material.input.locality ||
      row.landType !== "AGRICULTURAL" || age < 0 || age > pack.comparableMaxDays || !area || area.n <= 0n ||
      price <= 0n || duplicateRefs.has(row.transactionRef.trim().toUpperCase())) return [];
    return [{ row, rate: new Fraction(price).divide(area) }];
  });
  const sourceRefs = [...new Set([...subjectRefs, ...eligible.map(entry => entry.row.sourceId)])];
  if (eligible.length < 5 || new Set(eligible.map(entry => entry.row.group.trim().toUpperCase())).size < 2) {
    return reviewed.length >= 5 && eligible.length < 5
      ? abstain("INVALID_EVIDENCE", "CHECK_COMPARABLE_TRANSACTION_EVIDENCE", sourceRefs)
      : abstain("THIN_SAMPLE", "REQUEST_QUALIFIED_APPRAISAL", sourceRefs);
  }
  const rates = eligible.map(entry => entry.rate).sort((a, b) => a.compare(b));
  const min = rates[0]!, max = rates.at(-1)!;
  if (max.subtract(min).multiply(new Fraction(2n)).compare(quantile(rates, 5)) > 0) {
    return abstain("DISPERSION", "REQUEST_QUALIFIED_APPRAISAL", sourceRefs);
  }
  const percentile = rates.length >= 10;
  const dates = eligible.map(entry => entry.row.completedOn).sort();
  return {
    ...base, status: "RANGE", currency: "INR", unit: "PAISE", sourceRefs, count: rates.length,
    minPaise: (percentile ? quantile(rates, 1) : min).multiply(area).floor().toString(),
    maxPaise: (percentile ? quantile(rates, 9) : max).multiply(area).ceil().toString(),
    confidence: percentile ? "MODERATE" : "LOW", method: percentile ? "P10_P90" : "MIN_MAX",
    sampledFrom: dates[0]!, sampledTo: dates.at(-1)!,
  };
}

