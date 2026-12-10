export const goals = ["inherit", "sell", "borrow"] as const;
export const locales = ["kn", "en"] as const;
export const roles = ["OPERATOR", "REVIEWER", "ADMIN", "PACK_PUBLISHER", "PACK_REVIEWER", "MOCK_RECEIVER"] as const;
export const fields = ["PARCEL", "EXTENT", "HOLDER", "VILLAGE", "RELATIONSHIP", "ENCUMBRANCE", "BOUNDARY"] as const;
export const outcomes = ["CONFIRMED_FROM_SOURCE", "REJECTED", "DECLARED_ONLY", "UNRESOLVED"] as const;
export const sourceKinds = ["RTC", "MUTATION", "RELATIONSHIP", "DEED", "ENCUMBRANCE", "SKETCH", "NOTICE", "OFFICIAL_STATUS", "SALE_COMPARABLE"] as const;
export const purposes = ["ADVICE", "ADVICE_AND_SANDBOX"] as const;
export const questions = ["ASK_REVENUE_REQUIREMENTS", "ASK_SURVEY_REQUIREMENTS", "ASK_LENDER_REQUIREMENTS"] as const;
export const audiences = ["APPLICANT_PRINT", "STAFF_REVIEW", "MOCK_OFFICE"] as const;
export const actionKinds = ["ISSUE_PACKET", "SANDBOX_QUESTION"] as const;
export const approvalReasons = ["SCOPE_REVIEWED", "EVIDENCE_REVIEWED"] as const;
export const rejectionReasons = ["REVIEW_DECLINED", "EVIDENCE_INCOMPLETE", "OUTSIDE_SCOPE"] as const;
export const decisionReasons = [...approvalReasons, ...rejectionReasons] as const;
export type Goal = typeof goals[number];
export type Locale = typeof locales[number];
export type Role = typeof roles[number];
export type Field = typeof fields[number];
export type Outcome = typeof outcomes[number];
export type SourceKind = typeof sourceKinds[number];
export type Purpose = typeof purposes[number];
export type Question = typeof questions[number];
export type Audience = typeof audiences[number];
export type ActionKind = typeof actionKinds[number];
export type DecisionReason = typeof decisionReasons[number];
export type Stage = "DRAFT" | "EVIDENCE_REVIEW" | "CHECKLIST_READY" | "APPROVAL_PENDING" | "ISSUED_ADVISORY" | "NEEDS_SOURCE" | "SPECIALIST_ROUTE" | "CLOSED" | "WITHDRAWN";
export type EffectStage = "QUEUED" | "ACKED_SANDBOX" | "UNKNOWN_RESULT" | "FAILED" | "EXPIRED" | "NEEDS_REVIEW";

export interface Pointer { sourceId: string; pageIndex: number; field?: string; bounds?: [number, number, number, number] }
export interface SourceInput { kind: SourceKind; issuer: string; reference: string; issuedOn: string; dateText: string; version: string }
export interface Source extends SourceInput {
  id: string; pages: number; observedAt: string; checkedAt: string;
  assurance: "DOCUMENT_PRESENTED" | "MANUAL_ATTESTATION" | "AUTHORIZED_VERIFIED_SOURCE" | "FIXTURE_ONLY";
  custody: "DESK_TRANSIENT" | "STRUCTURED_ONLY"; sha256?: string;
}
export interface Candidate { fieldCode: Field; original: string; pointer: Pointer }
export interface ReviewInput extends Candidate { state: Outcome }
export interface Fact extends ReviewInput {
  id: string; reviewer: string; checkedAt: string; value?: { type: "TEXT" | "PARCEL" | "AREA"; canonical: string; unit?: "ACRE" };
  reason: string;
}
export interface Member { uid: string; role: Role; active: boolean }
export interface CaseInput { goal: Goal; locale: Locale; locality: string; purpose: Purpose; consentVersion: string; lenderCode?: string }
export interface Material {
  input: CaseInput; packVersion: string | null; sources: Source[]; facts: Fact[];
  comparables: Comparable[]; valuationId: string | null;
}
export interface CaseRecord {
  id: string; assigned: string[]; version: number; revision: number; stage: Stage; material: Material;
  createdAt: string; updatedAt: string; closedAt?: string; legalHold: boolean;
}
export interface Contact { name: string; walkIn: string; hours: string }
export interface Help {
  locality: string; version: string; checkedOn: string; validUntil: string;
  primary: Record<Locale, Contact>; alternate: Record<Locale, Contact>; synthetic: boolean;
}
export interface Pack {
  locality: string; version: string; validFrom: string; validUntil: string; checkedOn: string;
  publisher: string; reviewer: string; sourceRef: string; synthetic: boolean;
  lender?: { code: string; label: string; product: string; validUntil: string };
  allowedActions: ActionKind[]; sourceMaxDays: number; comparableMaxDays: number;
  officeRoutes?: Record<Goal, Record<Locale, Contact>>;
  extraEvidence?: Partial<Record<Goal, SourceKind[]>>;
  fee?: { amountPaise: string; sourceRef: string; checkedOn: string };
}
export interface ComparableInput {
  sourceId: string; locality: string; landType: "AGRICULTURAL" | "OTHER";
  transactionRef: string; group: string; completedOn: string; considerationPaise: string;
  extent: string; saleKind: "COMPLETED" | "LISTING"; related: boolean;
}
export interface Comparable extends ComparableInput { id: string; state: "PENDING" | "INCLUDED" | "EXCLUDED"; reason: string; reviewedBy?: string }
export type ValuationReason = "LIVE_NUMERIC_GATE" | "NUMERIC_PAUSED" | "SUBJECT_CONFLICT" | "SUBJECT_UNRESOLVED" | "THIN_SAMPLE" | "INVALID_EVIDENCE" | "DISPERSION" | "PACK_UNAVAILABLE";
export interface ValuationBase { id: string; checkedAt: string; methodVersion: "fixture-comp-v1"; packVersion: string | null; reviewedRevision: number; sourceRefs: string[]; basis: "INDICATIVE_COMPLETED_SALES"; environment: "SYNTHETIC" | "AUTHORIZED_DESK" }
export type Valuation = ValuationBase & (
  { status: "ABSTAINED"; reason: ValuationReason; nextActionCode: string } |
  { status: "RANGE"; currency: "INR"; unit: "PAISE"; minPaise: string; maxPaise: string; count: number; confidence: "LOW" | "MODERATE"; method: "MIN_MAX" | "P10_P90"; sampledFrom: string; sampledTo: string }
);
export interface ProposalInput { kind: ActionKind; audience: Audience; questionCode: Question; expiresMinutes?: number }
export interface Proposal {
  id: string; caseId: string; revision: number; packVersion: string; proposer: string;
  kind: ActionKind; audience: Audience; questionCode: Question; purpose: Purpose;
  locality: string; expiresAt: string; digest: string; createdAt: string;
}
export interface Approval { id: string; proposal: Proposal; reviewer: string; decidedAt: string; decision: "APPROVED" | "REJECTED"; reason?: DecisionReason }
export interface SandboxTask {
  actionId: string; caseId: string; questionCode: Question; locality: string; packVersion: string;
  expiresAt: string; createdAt: string; environment: "SANDBOX"; state: EffectStage;
}
export interface SandboxReceipt { kind: "SANDBOX_ACKNOWLEDGEMENT"; actionId: string; receiptKey: string; receivedAt: string; receiver: string; environment: "SANDBOX" }
export interface OfficialInput { sourceId: string; kind: "NOTICE" | "REQUEST" | "OFFICIAL_STATUS"; disposition: "AVAILABLE" | "CONFLICT" | "UNAVAILABLE"; timezone?: "Asia/Kolkata" }
export interface CaseEvent {
  id: string; kind: "VERIFIED_SOURCE_UPDATE" | "INTERNAL_REMINDER"; state: "PENDING" | "VERIFIED" | "SCHEDULED" | "REJECTED";
  createdAt: string; createdBy: string; source?: Source; eventKind?: OfficialInput["kind"]; disposition?: OfficialInput["disposition"];
  timezone?: "Asia/Kolkata"; checkedAt?: string; reviewer?: string; dueAt?: string;
  label?: "REVIEW_SOURCE" | "RETURN_TO_DESK" | "CHECK_STATUS";
}

