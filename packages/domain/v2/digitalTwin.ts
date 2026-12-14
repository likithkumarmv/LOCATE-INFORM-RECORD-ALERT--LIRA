/** Explainable case model. Every scenario is hypothetical and leaves the saved record untouched. */
export type TwinGoal = "MUTATION" | "PARTITION" | "SALE" | "LOAN";
export type TwinChange = "CURRENT" | "ADD_MISSING_HEIR" | "RESOLVE_DOCUMENT_CONFLICT" | "CLEAR_CHARGE" | "COMPLETE_RECORD_CHECKS";
export interface TwinIssue { code: string; severity: "BLOCK" | "REVIEW"; evidence: string[]; action: string }
export interface Twin {
  parcel: string | null; people: { token: string; relation: string; source: string }[];
  sources: { id: string; kind: string; assurance: string }[];
  issues: TwinIssue[]; facts: { label: string; value: string; source: string }[];
  valuation: { status: "ABSTAINED" | "INDICATIVE"; reason: string; comparableCount: number };
  synthetic: boolean;
  financial: ReturnType<typeof financialOptions>;
  closure: ReturnType<typeof caseClosure>;
}
import { caseClosure, financialOptions } from "./collective.js";
export interface TwinInput {
  synthetic?: boolean;
  parcel?: { village: string; surveyNumber: string; hissaNumber: string } | null;
  people: { displayToken: string; relationToDeceased: { kin: string; claim: string } }[];
  sources: { id: string; kind: string; assurance: string }[];
  documents: { id: string; docType?: string; discrepancyFlags?: { code: string; severity: string }[] }[];
  reconciliation?: { rtcAcres: number; akarbandAcres: number; extentMismatchPct: number; flags: string[] } | null;
  spatial?: { col11EncumbranceInr: number } | null;
  filing?: { ecYears?: number; cersaiSearch?: boolean; courtSearch?: boolean };
  evidence?: { count: number } | null;
  valuationAbstention?: string | null;
  result?: { hardBlock?: boolean } | null;
  agricultural?: boolean;
  requestedLoanInr?: number | null;
  bankReply?: string;
  officialOutcome?: string | null;
  officialReference?: string | null;
  updatedRecordChecked?: boolean;
}
const issue = (code: string, severity: TwinIssue["severity"], evidence: string[], action: string): TwinIssue => ({ code, severity, evidence, action });
export function buildTwin(input: TwinInput): Twin {
  const issues: TwinIssue[] = [];
  if (!input.sources.some(source => source.assurance === "AUTHORIZED_VERIFIED_SOURCE"))
    issues.push(issue("SOURCE_VERIFICATION_REQUIRED", "REVIEW", ["case sources"], "Check current authoritative records before relying on this case"));
  const flags = input.documents.flatMap(doc => (doc.discrepancyFlags ?? []).map(flag => ({ ...flag, document: doc.id })));
  for (const flag of flags) issues.push(issue(flag.code, flag.severity === "BLOCKER" ? "BLOCK" : "REVIEW", ["document:" + flag.document], "Review the source record and resolve this discrepancy"));
  if (input.reconciliation && input.reconciliation.extentMismatchPct > 0.01) issues.push(issue("EXTENT_MISMATCH", "BLOCK", ["RTC", "Akarband"], "Reconcile the measured and recorded extents"));
  if ((input.spatial?.col11EncumbranceInr ?? 0) > 0) issues.push(issue("OPEN_CHARGE", "BLOCK", ["RTC column 11"], "Obtain a current discharge or lender confirmation"));
  if (!input.filing?.courtSearch || !input.filing?.cersaiSearch || (input.filing?.ecYears ?? 0) < 30) issues.push(issue("SEARCHES_INCOMPLETE", "REVIEW", ["filing checklist"], "Record current court, CERSAI and encumbrance checks"));
  const parcel = input.parcel ? [input.parcel.village, input.parcel.surveyNumber, input.parcel.hissaNumber].join(" / ") : null;
  return { parcel, people: input.people.map(person => ({ token: person.displayToken, relation: person.relationToDeceased.kin, source: person.relationToDeceased.claim })),
    sources: input.sources.map(source => ({ id: source.id, kind: source.kind, assurance: source.assurance })), issues,
    facts: [{ label: "Parcel", value: parcel ?? "Unrecorded", source: "case input" },
      { label: "RTC extent", value: input.reconciliation ? String(input.reconciliation.rtcAcres) + " acres" : "Unrecorded", source: "RTC" },
      { label: "Akarband extent", value: input.reconciliation ? String(input.reconciliation.akarbandAcres) + " acres" : "Unrecorded", source: "Akarband" }],
    valuation: { status: input.valuationAbstention || !input.result || input.result.hardBlock ? "ABSTAINED" : "INDICATIVE",
      reason: input.valuationAbstention ?? (input.result?.hardBlock ? "TITLE_BLOCK" : !input.result ? "NO_APPROVED_PRICE" : "COMPARABLE_SALES"), comparableCount: input.evidence?.count ?? 0 }, synthetic: input.synthetic ?? false,
    financial: financialOptions({ agricultural: Boolean(input.agricultural), requestedInr: input.requestedLoanInr ?? null, bankReply: input.bankReply,
      landEvidenceComplete: issues.every(row => row.severity !== "BLOCK"), valuationStatus: input.valuationAbstention || !input.result || input.result.hardBlock ? "ABSTAINED" : "INDICATIVE" }),
    closure: caseClosure({ officialOutcome: input.officialOutcome ?? undefined, officialReference: input.officialReference ?? undefined,
      updatedRecordChecked: Boolean(input.updatedRecordChecked), unresolvedIssues: issues.length }) };
}
export function simulateTwin(twin: Twin, goal: TwinGoal, change: TwinChange | TwinChange[] = "CURRENT") {
  const changes = Array.isArray(change) ? [...new Set(change)] : [change];
  const issues = twin.issues.filter(row => !(changes.includes("RESOLVE_DOCUMENT_CONFLICT") && row.code === "EXTENT_MISMATCH")
    && !(changes.includes("CLEAR_CHARGE") && row.code === "OPEN_CHARGE") && !(changes.includes("COMPLETE_RECORD_CHECKS") && row.code === "SEARCHES_INCOMPLETE"));
  if (changes.includes("ADD_MISSING_HEIR")) issues.push(issue("POSSIBLE_MISSING_HEIR", "BLOCK", ["hypothetical family change"], "Confirm the person's identity and relationship with source records"));
  const goalChecks: Record<TwinGoal, string[]> = { MUTATION: ["SOURCE_VERIFICATION_REQUIRED", "MEMBER_NOT_DECLARED", "EXTENT_MISMATCH", "COURT_STAY", "POSSIBLE_MISSING_HEIR"],
    PARTITION: ["SOURCE_VERIFICATION_REQUIRED", "MEMBER_NOT_DECLARED", "EXTENT_MISMATCH", "COURT_STAY", "POSSIBLE_MISSING_HEIR"],
    SALE: ["SOURCE_VERIFICATION_REQUIRED", "MEMBER_NOT_DECLARED", "EXTENT_MISMATCH", "COURT_STAY", "POSSIBLE_MISSING_HEIR", "OPEN_CHARGE"],
    LOAN: ["SOURCE_VERIFICATION_REQUIRED", "MEMBER_NOT_DECLARED", "EXTENT_MISMATCH", "COURT_STAY", "POSSIBLE_MISSING_HEIR", "OPEN_CHARGE", "SEARCHES_INCOMPLETE"] };
  const relevant = issues.filter(row => goalChecks[goal].includes(row.code));
  const steps = relevant.map(row => ({ code: row.code, action: row.action, evidence: row.evidence }));
  if (twin.valuation.status === "ABSTAINED" && ["SALE", "LOAN"].includes(goal)) steps.push({ code: "VALUATION_ABSTAINED", action: "Add reviewed comparable sales and obtain a qualified valuation", evidence: [twin.valuation.reason] });
  const plan = steps.map((step, i) => ({ id: "review-" + i, ...step, dependsOn: [] as string[], parallel: true }));
  const finalReview = { id: "independent-review", action: "Independently review the resolved evidence and prepare the enquiry packet", dependsOn: plan.map(step => step.id), parallel: false };
  return { goal, change, changes, plan: [...plan, finalReview], status: steps.length ? "NEEDS_REVIEW" : "NO_MODELLED_BLOCK", issues, steps,
    disclaimer: "Hypothetical planning only. A clear simulation does not prove title, legal entitlement, price or lender approval." };
}
