/** Advisory grouping. Exact, reviewed identifiers are required for every suggested shared source. */
export interface SourceCase { caseId: string; district: string; taluk: string; village: string; parentSurvey: string; subdivision: string; sourceKind: string; issuer: string; reference: string; version: string; discrepancy: string; reviewed: boolean }
const norm = (value: string) => value.trim().toLocaleUpperCase("en-IN").replace(/\s+/g, " ");
export function collectiveCandidates(rows: SourceCase[]) {
  const groups = new Map<string, SourceCase[]>();
  for (const row of rows) {
    if (!row.reviewed || [row.caseId, row.district, row.taluk, row.village, row.parentSurvey, row.sourceKind, row.issuer, row.reference, row.version, row.discrepancy].some(v => !v.trim())) continue;
    const key = [row.district, row.taluk, row.village, row.parentSurvey, row.sourceKind, row.issuer, row.reference, row.version, row.discrepancy].map(norm).join("|");
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].filter(group => new Set(group.map(row => row.caseId)).size > 1).map(group => ({
    source: { district: group[0]!.district, taluk: group[0]!.taluk, village: group[0]!.village, parentSurvey: group[0]!.parentSurvey, kind: group[0]!.sourceKind, issuer: group[0]!.issuer, reference: group[0]!.reference, version: group[0]!.version },
    caseIds: [...new Set(group.map(row => row.caseId))].sort(), count: new Set(group.map(row => row.caseId)).size,
    status: "REVIEW_SHARED_SOURCE" as const, action: "Check the source once where permitted, then review each case independently",
  }));
}
export function caseClosure(input: { officialOutcome?: string; officialReference?: string; updatedRecordChecked: boolean; unresolvedIssues: number }) {
  const steps = [
    { name: "Official outcome", done: Boolean(input.officialOutcome?.trim()) },
    { name: "Official reference", done: Boolean(input.officialReference?.trim()) },
    { name: "Updated record checked", done: input.updatedRecordChecked },
    { name: "No unresolved issues", done: input.unresolvedIssues === 0 },
  ];
  return { status: steps.every(step => step.done) ? "READY_FOR_HUMAN_CLOSURE" : "OPEN", steps };
}
export function institutionalEconomics(input: { starts: number; feeInr: number; fixedCostInr: number; variableCostPerStartInr: number; minutesSavedPerStart: number; staffCostPerHourInr: number }) {
  const { starts, feeInr, fixedCostInr, variableCostPerStartInr, minutesSavedPerStart, staffCostPerHourInr } = input;
  if ([starts, feeInr, fixedCostInr, variableCostPerStartInr, minutesSavedPerStart, staffCostPerHourInr].some(v => !Number.isFinite(v) || v < 0) || starts < 1) throw new Error("Invalid economics input");
  const operatorSurplusInr = feeInr - fixedCostInr - starts * variableCostPerStartInr;
  const deskTimeValueInr = starts * minutesSavedPerStart * staffCostPerHourInr / 60;
  return { feePerStartInr: feeInr / starts, operatorSurplusInr, operatorMargin: feeInr ? operatorSurplusInr / feeInr : null,
    deskTimeValueInr, deskNetInr: deskTimeValueInr - feeInr,
    breakEvenMinutesPerStart: staffCostPerHourInr ? feeInr * 60 / starts / staffCostPerHourInr : null };
}
export function financialOptions(input: { agricultural: boolean; requestedInr: number | null; landEvidenceComplete: boolean; valuationStatus: string; bankReply?: string }) {
  const amount = input.requestedInr;
  const refused = input.bankReply === "BANK_REFUSED";
  const agriculturalSmall = !refused && input.agricultural && amount !== null && amount > 0 && amount <= 200_000;
  return { routes: [
    { id: "AGRICULTURAL_COLLATERAL_FREE_ENQUIRY", relevant: agriculturalSmall,
      action: "Ask an eligible bank about the collateral-free agricultural loan route and its documentation",
      reason: refused ? "A recorded bank refusal needs review before another enquiry" : agriculturalSmall ? "Requested amount is within the RBI's ₹2 lakh agricultural collateral-free threshold" : "This route needs an agricultural purpose and a requested amount of at most ₹2 lakh" },
    { id: "LAND_BACKED_ENQUIRY", relevant: Boolean(!refused && amount !== null && amount > 0 && input.landEvidenceComplete && input.valuationStatus === "INDICATIVE"),
      action: "Request a lender assessment using current reviewed evidence",
      reason: refused ? "A recorded bank refusal needs review before another enquiry" : !amount ? "No loan amount recorded" : input.landEvidenceComplete && input.valuationStatus === "INDICATIVE" ? "Case preparation is available for lender review" : "Land evidence or reviewed valuation is incomplete" },
  ], disclaimer: "An enquiry route is not eligibility, sanction, collateral acceptance or a price. The lender decides." };
}
