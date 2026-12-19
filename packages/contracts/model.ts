export const goals = ["inherit", "sell", "borrow"] as const;
export const locales = ["kn", "en"] as const;
export const roles = ["OPERATOR", "REVIEWER", "ADMIN", "PACK_PUBLISHER", "PACK_REVIEWER", "MOCK_RECEIVER",
  "CENTRAL_REVIEWER", "SAFETY_LEAD", "DLSA_PARTNER", "WITNESS"] as const;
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
export const stages = ["DRAFT", "EVIDENCE_REVIEW", "CHECKLIST_READY", "APPROVAL_PENDING", "ISSUED_ADVISORY", "NEEDS_SOURCE", "SPECIALIST_ROUTE",
  "CLOSED", "WITHDRAWN", "HEIR_DISCOVERY", "OUTREACH", "READY_FOR_VA", "INCOMPLETE_FOR_VA", "SUBMITTED_TO_VA", "OBJECTION_PENDING", "FROZEN", "WATCHING"] as const;
export type Stage = typeof stages[number];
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
export interface CaseInput {
  goal: Goal; locale: Locale; locality: string; purpose: Purpose; consentVersion: string; lenderCode?: string;
  loanAmountPaise?: string; loanPurpose?: "AGRICULTURE" | "OTHER";
  parcel?: { district: string; taluk: string; hobli: string; village: string; surveyNumber: string; hissaNumber: string };
}
export interface Material {
  input: CaseInput; packVersion: string | null; sources: Source[]; facts: Fact[];
  comparables: Comparable[]; valuationId: string | null;
}
export interface CaseRecord {
  id: string; assigned: string[]; version: number; revision: number; stage: Stage; material: Material;
  createdAt: string; updatedAt: string; closedAt?: string; legalHold: boolean;
  mutationCertifiedAt?: string;    // when the official mutation outcome was entered; starts the evidence retention clock (R13)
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
export type ValuationReason = "LIVE_NUMERIC_GATE" | "NUMERIC_PAUSED" | "SUBJECT_CONFLICT" | "SUBJECT_UNRESOLVED" | "THIN_SAMPLE" | "INVALID_EVIDENCE" | "DISPERSION" | "PACK_UNAVAILABLE"
  | "HEIR_UNREACHED" | "DISPUTE_OPEN";
export interface ValuationBase { id: string; checkedAt: string; methodVersion: "fixture-comp-v1"; packVersion: string | null; reviewedRevision: number; sourceRefs: string[]; basis: "INDICATIVE_COMPLETED_SALES"; environment: "SYNTHETIC" | "AUTHORIZED_DESK" }
export type Valuation = ValuationBase & (
  { status: "ABSTAINED"; reason: ValuationReason; nextActionCode: string } |
  { status: "RANGE"; currency: "INR"; unit: "PAISE"; minPaise: string; maxPaise: string; count: number; confidence: "LOW" | "MODERATE"; method: "MIN_MAX" | "P10_P90"; sampledFrom: string; sampledTo: string;
    /** Optional only for ranges stored before v2; every new range sets them (P01-P12, V13). */
    label?: "INDICATIVE_REGISTERED_PRICE_RANGE"; cvBasisPoints?: number; guidanceValuePaise?: string; likelyBelowMarket?: boolean }
);
/** v2 name (spec 4.1); storage keeps the v1 collection and field names. */
export type PriceRange = Valuation;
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

// ---------- v2: people who may be heirs (Final PRD, build spec §4) ----------
export const contactStatuses = ["NOT_STARTED", "IN_PROGRESS", "HEARD_CONFIRMED", "HEARD_DISPUTED", "HEARD_NOT_CONFIRMED",
  "PENDING_PRIVATE_CONFIRMATION", "DECLINED_CONTACT", "NOT_REACHED_NOT_INFORMED", "OBJECTION_PENDING"] as const;
export const identityTiers = ["NONE", "TIER_A_HANDSET", "TIER_A_SHARED_PHONE", "TIER_B_IN_PERSON", "TIER_B_REFEREE", "TIER_C_AADHAAR"] as const;
export const claimLabels = ["REVIEWED_FACT", "REPORTED_CLAIM", "UNKNOWN", "OFFICIAL_OUTCOME"] as const;
export const kins = ["CHILD", "SPOUSE", "PARENT", "SIBLING"] as const;
export const sexes = ["F", "M", "OTHER", "UNKNOWN"] as const;
export const aliveStates = ["ALIVE", "REPORTED_DECEASED", "DEATH_VERIFIED", "UNKNOWN"] as const;
export const heirLanguages = ["kn", "en", "ta", "te", "mr", "ur", "tcy", "kok", "lmn", "OTHER"] as const;
export const channelPlans = ["IN_PERSON_DAY0", "LIVE_CALL_FIRST", "IVR_OK"] as const;
export const personFlags = ["POSSIBLE_MISSING_HEIR", "SINGLE_SOURCE_NUMBER", "SAME_DAY_FEMALE_CONFIRMATIONS", "GRANT_OR_TRUST_LAND", "LINEAGE_GAP",
  "DEATH_CLAIM_UNVERIFIED", "GUARDIAN_CONFLICT", "EXISTING_CHARGE", "PERSONAL_LAW_ROUTE", "SHARED_NUMBER"] as const;
export type ContactStatus = typeof contactStatuses[number];
export type IdentityTier = typeof identityTiers[number];
export type ClaimLabel = typeof claimLabels[number];
export type Kin = typeof kins[number];
export type Sex = typeof sexes[number];
export type AliveState = typeof aliveStates[number];
export type HeirLanguage = typeof heirLanguages[number];
export type ChannelPlan = typeof channelPlans[number];
export type PersonFlag = typeof personFlags[number];

/** One reported relationship edge. `via` absent means the relation is directly to the deceased ("D"). */
export interface Relation { kin: Kin; via?: string; label: string; claim: ClaimLabel; evidence: Pointer[] }
export interface Person {
  id: string;
  displayToken: string;            // "H3"; real name lives only in the encrypted vault
  relationToDeceased: Relation;
  branchOf?: string;               // personId of the predeceased ancestor this person inherits through
  sexReported: Sex;
  alive: { state: AliveState; claimBy?: string; evidence?: Pointer[] };
  minor: boolean; guardianPersonId?: string; guardianConflict: boolean;
  isApplicant: boolean;
  protected: boolean;
  language: HeirLanguage;
  channelPlan: ChannelPlan;
  contactStatus: ContactStatus;
  identityTier: IdentityTier;
  erasedAt?: string;               // DPDP erasure (R13): stored numbers removed; the salted log leaf stays
  heardAt?: string;                // only a completed readback sets this (V2)
  consentId?: string;
  dnc: boolean;
  flags: PersonFlag[];
  siblingList?: { labels: string[]; recordedAt: string; recordedBy: string };
  /** Spoken-consent time, and a silent duress signal that only central and safety staff may learn of. */
  dpdpConsentAt?: string; duressAt?: string; objectionWithdrawnAt?: string;
  ownPhone: boolean; elderly: boolean;
  ladder?: { startedAt: string; alternateRequestedAt?: string; handedOffAt?: string; spentPaise: number; fastDemoFirstCall?: true };
  version: number;
}
export const religions = ["HINDU", "BUDDHIST", "JAIN", "SIKH", "MUSLIM", "CHRISTIAN", "PARSI", "JEWISH", "OTHER", "UNKNOWN"] as const;
export type Religion = typeof religions[number];
export interface Deceased { token: "D"; sexReported: Sex }
export interface FamilyAnswers {
  religion?: Religion; deceasedSex?: Sex;
  acquisition?: "ANCESTRAL" | "SELF_ACQUIRED" | "INHERITED_FROM_PARENT" | "INHERITED_FROM_HUSBAND" | "UNKNOWN";
  priorPartition?: "NONE" | "REGISTERED" | "DECREED" | "ORAL" | "UNKNOWN";
  deathDate?: string;              // ISO date as reported; compared against fixed statutory dates only
  will?: "YES" | "NO" | "UNKNOWN";
  remarriageOrAdoption?: "YES" | "NO" | "UNKNOWN";
  muslimSchool?: "HANAFI" | "SHAFII" | "SHIA" | "OTHER" | "UNKNOWN";
  daughters?: Record<string, { aliveOn20050909?: "YES" | "NO" | "UNKNOWN"; marriedBefore19940730?: "YES" | "NO" | "UNKNOWN" }>;
}
export interface Family { deceased: Deceased; answers: FamilyAnswers; version: number; updatedAt: string }

// ---------- Contact vault (separate collection, encrypted) ----------
export const provenanceSources = ["HEIR_OWN_DOC", "NON_APPLICANT_HEIR", "APPLICANT", "OPERATOR_ENTRY", "HEIR_SELF"] as const;
export type ProvenanceSource = typeof provenanceSources[number];
export interface ContactPoint {
  id: string; personId: string; caseId: string;
  kind: "MOBILE" | "LANDLINE" | "WHATSAPP" | "POSTAL" | "EMAIL";
  cipher: string; lookupHmac: string;
  provenance: { source: ProvenanceSource; byPersonId?: string; at: string }[];
  counts: boolean;
  blocked: boolean; blockReason?: "APPLICANT_NUMBER" | "OPERATOR_NUMBER" | "CENTRE_NUMBER" | "DNC";
  registeredForReadback: boolean;
  hint: string;                    // last two digits, the only part staff see after entry (S11)
  createdAt: string;
}

// ---------- Outreach ----------
export const attemptChannels = ["SMS_HEADSUP", "SMS_INFO", "PUSH_CALL", "CALLBACK", "IN_PERSON", "LETTER", "OPERATOR_CALL"] as const;
export const attemptOutcomes = ["QUEUED", "NO_ANSWER", "BUSY", "FAILED", "ANSWERED_ABANDONED", "PRESSED_9_LATER", "SAFE_CODE_FAIL",
  "READBACK_COMPLETE", "DELIVERED", "UNDELIVERED", "VISIT_DONE", "VISIT_NOT_FOUND", "NOT_UNDERSTOOD", "NOT_SENT"] as const;
export type AttemptChannel = typeof attemptChannels[number];
export type AttemptOutcome = typeof attemptOutcomes[number];
export interface ContactAttempt {
  id: string; personId: string; channel: AttemptChannel; preConsent: boolean;
  scheduledAt: string; startedAt?: string; endedAt?: string; providerRefHash?: string; providerRefCipher?: string; outcome: AttemptOutcome;
  smsReconciledAt?: string; lateSmsOutcome?: "DELIVERED" | "UNDELIVERED"; lateSmsOutcomeAt?: string;
  visit?: { operatorUid: string; geoHash: string; photoSha256: string; heirCodeOk: boolean };
  contactPointId?: string; costPaise: number;
  dpdp?: { noticeVersion: string; language: string; at: string; purposeCodes: string[] }; simulated?: boolean;
  script?: { step: ScriptStep; answers: Partial<Record<"MISSING" | "WRONG", AnswerValue>>; spoken?: ("MISSING" | "WRONG")[]; consent?: boolean; statementId?: string; misses?: number };
}
export const scriptSteps = ["OPENING", "MISSING", "WRONG", "READBACK", "CHECK", "CONSENT", "TAKEBACK", "DONE"] as const;
export type ScriptStep = typeof scriptSteps[number];

// ---------- Statements (Record) ----------
export const answerValues = ["YES", "NO", "MISSING_PERSON", "WRONG", "DISPUTE", "NONE"] as const;
export type AnswerValue = typeof answerValues[number];
export interface StatementAnswer { itemCode: string; mode: "DTMF" | "SPOKEN" | "IN_PERSON"; value: AnswerValue; spokenReview?: { reviewer: string; at: string } }
export interface Statement {
  id: string; personId: string; caseId: string; version: number; prevLeafHash?: string;
  channel: "CALL" | "CALLBACK" | "IN_PERSON" | "SELF_SERVICE";
  contactRef: string;              // the call attempt or visit this statement came from (V5 needs a different one)
  itemsRead: { code: string; textSha256: string; audioPromptId?: string }[];
  answers: StatementAnswer[];
  againstInterest: boolean;
  status: "RECORDED" | "PENDING_PRIVATE_CONFIRMATION" | "PENDING_SPOKEN_REVIEW" | "SUPERSEDED";
  noLegalEffectNote?: boolean;
  identityTierAtTime: IdentityTier;
  leafIndex: number; leafHash: string; receiptCodeHmac: string;
  createdAt: string;
}
export interface ConsentArtefact {
  id: string; personId: string; purpose: string; dataItems: string[]; recipients: ("VA" | "DLSA" | "TAHSILDAR" | "LENDER")[];
  validUntil: string; givenVia: "CALL" | "IN_PERSON"; revokedAt?: string; leafIndex: number;
}

// ---------- Transparency log ----------
export const leafKinds = ["STATEMENT", "CONSENT", "FREEZE", "FILE_SUBMITTED", "OUTCOME_DIFF", "CORRECTION", "SEAL"] as const;
export type LeafKind = typeof leafKinds[number];
export interface LogLeaf { index: number; leafHash: string; kind: LeafKind; caseIdHash: string; at: string }
export interface TreeHead { size: number; rootHash: string; at: string; kmsKeyVersion: string; signature: string }
export interface WitnessReceipt { treeSize: number; witness: string; at: string; ok: boolean; detail?: string }

// ---------- Parcels and Alert ----------
export const landTypes = ["PRIVATE", "GRANT", "PTCL", "TRUST", "GOVERNMENT", "INSTITUTIONAL", "UNKNOWN"] as const;
export type LandType = typeof landTypes[number];
export interface ChargeRef { kind: "MORTGAGE" | "LIEN" | "ATTACHMENT" | "OTHER"; holder: string; sourcePointer?: Pointer }
export interface Parcel { id: string; ulpin?: string; surveyNumber: string; hissa?: string; village: string; taluk: string; landType: LandType; chargesKnown: ChargeRef[] }
export interface Watch { id: string; parcelId: string; personId: string; kinds: ("STAGE" | "NAME" | "CHARGE")[]; createdBy: "FILE" | "HEIR_REQUEST"; active: boolean }
export interface AlertDelivery {
  id: string; watchId: string; personId: string; template: string; officialDateText?: string; channel: "SMS" | "CALL" | "LETTER";
  attemptId?: string;
  state: "QUEUED" | "PROVIDER_ACCEPTED" | "DELIVERED" | "UNDELIVERED" | "DELIVERY_UNKNOWN" | "NOT_SENT" | "SENT" | "FAILED" | "SUPPRESSED_PROTECTED"; createdAt: string;
}
export interface Freeze { id: string; caseId: string; by: "HEIR" | "VA" | "DLSA" | "REVIEWER"; at: string; reasonCode: string; leafIndex: number; liftedAt?: string }

// ---------- Flags, referrals, money ----------
export interface Flag {
  id: string; kind: PersonFlag; raisedBy: "RULES" | "OBJECTOR_AGENT" | "STAFF" | "AGENT"; persons: string[]; evidence: Pointer[];
  closedBy?: [string, string]; closeReason?: string; createdAt: string; sameDayKey?: string;
}
export interface Referral {
  id: string; personId: string; to: "DLSA" | "TAHSILDAR" | "RI" | "ADVOCATE_PANEL" | "ONE_STOP_CENTRE";
  kind: "LEGAL_AID" | "OBJECTION_HELP" | "MEDIATION" | "PERSONAL_LAW_REVIEW"; consentId: string;
  state: "OFFERED" | "ACCEPTED" | "DONE" | "BLOCKED"; blockedReason?: "UNREACHED_HEIR" | "MINOR_INVOLVED" | "FORGERY_SUSPECTED" | "HEIR_PROTECTED";
}
export interface Payment {
  id: string; caseId: string; layer: "B02_DESK"; amountPaise: string; provider: "RAZORPAY" | "FAKE"; providerRefHash: string;
  state: "CREATED" | "PAID" | "REFUNDED" | "WAIVED"; waiverReason?: "WOMAN_HEIR_OPENER" | "BPL" | "HEIR_WATCH";
}
export interface LedgerEntry {
  id: string; payer: "NEUTRAL_FUND" | "APPLICANT"; operatorUid?: string;
  kind: "DESK_BASE" | "VERIFIED_VISIT" | "HEIR_REACHED_BONUS" | "LETTER" | "ESCALATION"; amountPaise: string; attemptId?: string;
}

