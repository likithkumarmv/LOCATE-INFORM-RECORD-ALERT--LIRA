import { simulateTwin, type Twin } from "./digitalTwin.js";
import { jurisdiction, stateCodes, type StateCode } from "./states.js";

/** Advisory outputs. None of these functions changes a case, grants rights, or predicts an office decision. */
export function familyConsequence(caseIds: string[], sourceVerified: boolean, affectedCaseIds: string[] = caseIds) {
  const affected = new Set(affectedCaseIds);
  return [...new Set(caseIds)].map(caseId => ({ caseId, sourceCheck: sourceVerified ? "RECHECK_EACH_CASE" : "VERIFY_SHARED_SOURCE",
    packetStatus: affected.has(caseId) ? "REVIEW_REQUIRED" : "UNCHANGED", action: affected.has(caseId)
      ? "Recheck this family's evidence and regenerate any stale packet before use" : "No change modelled for this family" }));
}

export function goalPathways(twin: Twin) {
  return (["MUTATION", "PARTITION", "SALE", "LOAN"] as const).map(goal => {
    const plan = simulateTwin(twin, goal);
    return { goal, status: plan.status, blockers: plan.steps, nextAction: plan.steps[0]?.action ?? "Obtain independent review of the evidence" };
  });
}

export function householdSheet(twin: Twin, state: StateCode, estimate: { travelInr?: number; lostWagesInr?: number; documentInr?: number } = {}) {
  const amounts = [estimate.travelInr ?? 0, estimate.lostWagesInr ?? 0, estimate.documentInr ?? 0];
  if (amounts.some(n => !Number.isFinite(n) || n < 0)) throw new Error("Invalid household expense");
  const paths = goalPathways(twin);
  return { parcel: twin.parcel, state, currency: "INR", costs: { travelInr: amounts[0], lostWagesInr: amounts[1], documentInr: amounts[2], totalInr: amounts.reduce((a, b) => a + b, 0) },
    actions: paths.map(path => ({ goal: path.goal, nextAction: path.nextAction, blockers: path.blockers.map(item => item.code) })),
    provenance: "USER_ESTIMATE", disclaimer: "Expense entries are household estimates. Office fees and outcomes must be checked locally." };
}

export function returnReasonAnalysis(reasons: { code: string; provenance: "OBSERVED" | "SYNTHETIC" }[]) {
  const counts = new Map<string, { observed: number; synthetic: number }>();
  for (const row of reasons) {
    const count = counts.get(row.code) ?? { observed: 0, synthetic: 0 };
    count[row.provenance === "OBSERVED" ? "observed" : "synthetic"]++;
    counts.set(row.code, count);
  }
  return [...counts].map(([code, count]) => ({ code, ...count, action: "Check this requirement against the current office checklist before filing" }))
    .sort((a, b) => b.observed - a.observed || a.code.localeCompare(b.code));
}

export function syntheticValuationExample(salesLakhPerAcre: number[], acres: number) {
  if (salesLakhPerAcre.length < 5 || salesLakhPerAcre.some(n => !Number.isFinite(n) || n <= 0) || !Number.isFinite(acres) || acres <= 0)
    throw new Error("At least five positive example sales and positive acreage are required");
  const ordered = [...salesLakhPerAcre].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  const medianLakhPerAcre = ordered.length % 2 ? ordered[middle]! : (ordered[middle - 1]! + ordered[middle]!) / 2;
  return { salesLakhPerAcre: ordered, acres, medianLakhPerAcre, grossReferenceLakh: medianLakhPerAcre * acres, provenance: "SYNTHETIC" as const,
    caveat: "Illustrative arithmetic only. No title, area, local adjustment, tax, sale price or loan value is certified." };
}

export type LifeEvent = "DEATH" | "MARRIAGE" | "INHERITANCE" | "SALE_INTENT" | "BORROW_INTENT" | "RECORD_CHANGED";
export function earlyDetection(event: LifeEvent, twin: Twin) {
  const actions: Record<LifeEvent, string> = {
    DEATH: "Check the family tree and current record before mutation preparation", MARRIAGE: "Check whether the family declarations need updating",
    INHERITANCE: "Review all potentially affected heirs and title documents", SALE_INTENT: "Review title, charges, and sale evidence before an enquiry",
    BORROW_INTENT: "Review title, current charges, and lender documentation", RECORD_CHANGED: "Compare the new official record with saved evidence and invalidate stale outputs",
  };
  return { event, action: actions[event], recordedIssues: twin.issues.map(issue => issue.code), prediction: false,
    disclaimer: "A reported life event is a review trigger, not proof that a record changed." };
}

export interface MeasuredCase { provenance: "OBSERVED" | "SYNTHETIC"; independentlyVerified?: boolean; repeatVisitsBefore: number; repeatVisitsAfter: number;
  staffMinutesBefore: number; staffMinutesAfter: number; householdCostBeforeInr: number; householdCostAfterInr: number;
  householdTravelMinutesBefore?: number; householdTravelMinutesAfter?: number }
export function impactEvidence(rows: MeasuredCase[]) {
  const group = (provenance: MeasuredCase["provenance"]) => {
    const subset = rows.filter(row => row.provenance === provenance);
    const delta = (before: keyof MeasuredCase, after: keyof MeasuredCase) => subset.reduce((sum, row) => sum + Number(row[before] ?? 0) - Number(row[after] ?? 0), 0);
    return { cases: subset.length, visitsSaved: delta("repeatVisitsBefore", "repeatVisitsAfter"), staffMinutesSaved: delta("staffMinutesBefore", "staffMinutesAfter"),
      householdCostAvoidedInr: delta("householdCostBeforeInr", "householdCostAfterInr"), householdTravelMinutesSaved: delta("householdTravelMinutesBefore", "householdTravelMinutesAfter") };
  };
  return { observed: group("OBSERVED"), synthetic: group("SYNTHETIC") };
}

export function institutionalRoi(measured: ReturnType<typeof impactEvidence>, staffCostPerHourInr: number, feeInr: number) {
  if (![staffCostPerHourInr, feeInr].every(n => Number.isFinite(n) && n >= 0)) throw new Error("Invalid ROI input");
  const valueInr = measured.observed.staffMinutesSaved * staffCostPerHourInr / 60;
  return { observedCases: measured.observed.cases, measuredTimeValueInr: valueInr, feeInr, netInr: measured.observed.cases ? valueInr - feeInr : null,
    status: measured.observed.cases ? "OBSERVED_INPUTS" : "NO_OBSERVED_BASELINE", disclaimer: "Staff time value is a scenario, not a realized cash saving." };
}

export function manualComparison(rows: MeasuredCase[]) {
  const observed = rows.filter(row => row.provenance === "OBSERVED" && row.independentlyVerified);
  return { pairedCases: observed.length, manual: { visits: observed.reduce((n, r) => n + r.repeatVisitsBefore, 0), staffMinutes: observed.reduce((n, r) => n + r.staffMinutesBefore, 0) },
    liraAssisted: { visits: observed.reduce((n, r) => n + r.repeatVisitsAfter, 0), staffMinutes: observed.reduce((n, r) => n + r.staffMinutesAfter, 0) },
    status: observed.length ? "PAIRED_SECOND_REVIEWER" : "NOT_INDEPENDENTLY_VERIFIED", limitation: "Second reviewer checks the recorded pair; the comparison is not randomized and cannot establish causation." };
}

export function stateExpansion(state: StateCode) {
  const rule = jurisdiction({ state });
  return { state, recordName: rule.recordName ?? null, localRuleStatus: rule.needsAdvocate ? "LOCAL_REVIEW_REQUIRED" : "KARNATAKA_HINDU_PATH_ONLY",
    checks: ["Confirm current state law and official citations", "Map local record names and source access", "Review language and forms with local professionals", "Test with synthetic fixtures before real cases"],
    supportedStates: stateCodes.length, disclaimer: "Listing a state is not certification of its land or succession workflow." };
}
