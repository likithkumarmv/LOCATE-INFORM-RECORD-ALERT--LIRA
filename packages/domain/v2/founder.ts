import type { Twin } from "./digitalTwin.js";
import { goalPathways, type MeasuredCase } from "./strategy.js";

export function prioritizeInterventions(actions: { id: string; label: string; cases: { id: string; remaining: string[] }[]; verified: boolean; minutes: number }[]) {
  return actions.map(action => {
    if (!Number.isFinite(action.minutes) || action.minutes <= 0) throw new Error("Invalid review time");
    const cases = [...new Map(action.cases.map(row => [row.id, row])).values()];
    const advancing = action.verified ? cases.filter(row => row.remaining.length === 0).length : 0;
    return { id: action.id, label: action.label, verified: action.verified, possibleCases: cases.length,
      advancingToNextReview: advancing, cases: cases.map(row => ({ ...row, status: !action.verified ? "SOURCE_CHECK_REQUIRED" : row.remaining.length ? "SEPARATE_REVIEW_REQUIRED" : "NEXT_REVIEW_POSSIBLE" })),
      minutes: action.minutes, possiblePerHour: Math.round(cases.length * 60 / action.minutes * 10) / 10,
      caveat: "Potential desk progress only. No case outcome or ownership decision follows automatically." };
  }).sort((a, b) => b.advancingToNextReview - a.advancingToNextReview || b.possibleCases - a.possibleCases);
}

export function minimumSafeExpense(twin: Twin, input: { documentCopyInr: number; appraisalInr: number; travelInr: number; lostWagesInr: number }) {
  if (Object.values(input).some(n => !Number.isFinite(n) || n < 0)) throw new Error("Invalid expense");
  const loan = goalPathways(twin).find(path => path.goal === "LOAN")!;
  const waitForValuation = twin.valuation.status === "ABSTAINED" || loan.blockers.some(step => step.code === "OPEN_CHARGE" || step.code === "POSSIBLE_MISSING_HEIR");
  return { now: [{ action: "Confirm the current official record and ask the relevant desk what it requires", estimateInr: 0 }],
    defer: [{ action: "Optional paid appraisal", estimateInr: input.appraisalInr, reason: waitForValuation ? "The recorded evidence does not support a valuation yet" : "Confirm the lender requires this appraisal before paying" },
      { action: "Extra document copy", estimateInr: input.documentCopyInr, reason: "Confirm the exact required version before buying another copy" }],
    unavoidableEstimateInr: input.travelInr + input.lostWagesInr, potentiallyDeferredInr: input.appraisalInr + input.documentCopyInr,
    warning: "Check filing deadlines and mandatory fees with the office. This plan cannot waive an official requirement." };
}

export function valuationRange(result: { hardBlock?: boolean; distressLowInr?: number | null; adjustedHighInr?: number | null; realizableMidInr?: number | null; confidenceBand?: string }, reviewedSales: number, abstention?: string | null) {
  const low = result.distressLowInr, high = result.adjustedHighInr;
  if (abstention || result.hardBlock || reviewedSales < 5 || low == null || high == null || low <= 0 || high < low)
    return { status: "ABSTAINED" as const, lowInr: null, highInr: null, confidence: "UNESTABLISHED", reason: abstention ?? "INSUFFICIENT_REVIEWED_EVIDENCE" };
  return { status: "INDICATIVE" as const, lowInr: low, highInr: high, midpointInr: result.realizableMidInr ?? null,
    confidence: "UNCALIBRATED", reason: "Five or more reviewed sales; range is a model output without independent coverage validation" };
}

export function understandingCheck(expected: string, selected: string) {
  return { understood: expected === selected, next: expected === selected ? "Continue with the evidence plan" : "Review the recommendation with an assisted reader before proceeding" };
}

export function requirementConflicts(rows: { code: string; office: string; requirement: string }[]) {
  const grouped = new Map<string, { office: string; requirement: string }[]>();
  for (const row of rows) if (row.code && row.office && row.requirement)
    grouped.set(row.code, [...(grouped.get(row.code) ?? []), { office: row.office, requirement: row.requirement }]);
  return [...grouped].filter(([, entries]) => new Set(entries.map(row => row.requirement.trim().toUpperCase())).size > 1)
    .map(([code, entries]) => ({ code, entries, action: "Ask the responsible office to confirm its current written requirement" }));
}

export function cultivationHistory(rows: { reportedBy: string; asOf: string; description: string; source: string }[]) {
  return [...rows].sort((a, b) => a.asOf.localeCompare(b.asOf)).map(row => ({ ...row, status: "REPORTED_USE_ONLY", warning: "Cultivation account is not surveyed boundary or ownership evidence" }));
}

export function alternativePaths(twin: Twin) {
  return goalPathways(twin).map(path => ({ goal: path.goal, remaining: path.blockers.length, firstReview: path.nextAction,
    status: path.blockers.length ? "NEEDS_EVIDENCE" : "INDEPENDENT_REVIEW_REQUIRED" })).sort((a, b) => a.remaining - b.remaining);
}

export function independentBenchmark(rows: (MeasuredCase & { evidenceReference?: string })[]) {
  const verified = rows.filter(row => row.provenance === "OBSERVED" && row.independentlyVerified && row.evidenceReference?.trim());
  return { verifiedPairs: verified.length, visitsBefore: verified.reduce((n, row) => n + row.repeatVisitsBefore, 0), visitsAfter: verified.reduce((n, row) => n + row.repeatVisitsAfter, 0),
    status: verified.length ? "SECOND_REVIEWED_OBSERVATION" : "NO_INDEPENDENTLY_REVIEWED_PAIR", limitation: "A second reviewer checks the cited records. Causal savings require a prospective comparison." };
}

export function renewalAnalysis(input: { starts: number; feeInr: number; fixedCostInr: number; variableCostPerFileInr: number; minutesSavedPerFile: number; hourlyValueInr: number; usableShare: number }) {
  if (Object.values(input).some(n => !Number.isFinite(n) || n < 0) || input.starts < 1 || input.usableShare > 1) throw new Error("Invalid renewal inputs");
  const providerSurplusInr = input.feeInr - input.fixedCostInr - input.starts * input.variableCostPerFileInr;
  const buyerTimeValueInr = input.starts * input.minutesSavedPerFile * input.hourlyValueInr * input.usableShare / 60;
  return { providerSurplusInr, buyerNetInr: buyerTimeValueInr - input.feeInr,
    status: providerSurplusInr > 0 && buyerTimeValueInr > input.feeInr ? "ECONOMICS_SUPPORT_RENEWAL_REVIEW" : "REPRICE_OR_REDESIGN",
    caveat: "Scenario only. Renewal requires verified demand, total costs, safe outcomes and buyer approval." };
}
