import { Type as T, type Static, type TSchema } from "@sinclair/typebox";
import { actionKinds, audiences, decisionReasons, fields, goals, locales, outcomes, purposes, questions, roles, sourceKinds, stages } from "./model.js";

export const obj = <P extends Record<string, TSchema>>(props: P) => T.Object(props, { additionalProperties: false });
export const str = (max = 160) => T.String({ minLength: 1, maxLength: max, pattern: "\\S" });
export const id = T.String({ pattern: "^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$" });
export const code = T.String({ pattern: "^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$" });
export const sha = T.String({ pattern: "^[a-f0-9]{64}$" });
export const date = T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
export const timestamp = T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}T(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d{1,3})?Z$" });
const paise = T.String({ pattern: "^\\d{1,16}$" });
export const positive = T.Integer({ minimum: 1 });
export const nill = <S extends TSchema>(schema: S) => T.Union([schema, T.Null()]);
export const optional = T.Optional;
export const list = <S extends TSchema>(schema: S, max = 64) => T.Array(schema, { maxItems: max });
export const enumeration = <const Z extends readonly string[]>(values: Z) => T.Union(values.map(value => T.Literal(value))) as unknown as ReturnType<typeof T.Unsafe<Z[number]>>;
export const locale = enumeration(locales), goal = enumeration(goals), role = enumeration(roles);
export const purpose = enumeration(purposes), audience = enumeration(audiences), question = enumeration(questions), action = enumeration(actionKinds);
export const fieldCode = enumeration(fields), sourceKind = enumeration(sourceKinds);
const readiness = enumeration(["QUESTIONS_ONLY", "REVIEW_REQUIRED", "SOURCE_UNAVAILABLE", "READY_FOR_LENDER_ENQUIRY",
  "READY_FOR_TITLE_AND_SURVEY_ENQUIRY", "READY_FOR_REVENUE_ENQUIRY", "AWAITING_LENDER"]);
export const stage = enumeration(stages);
const assurance = enumeration(["DOCUMENT_PRESENTED", "MANUAL_ATTESTATION", "AUTHORIZED_VERIFIED_SOURCE", "FIXTURE_ONLY"]);
const actionState = enumeration(["QUEUED", "ACKED_SANDBOX", "UNKNOWN_RESULT", "FAILED", "EXPIRED", "NEEDS_REVIEW"]);

export const empty = obj({});
export const caseInput = obj({ goal, locale, locality: id, purpose, consentVersion: code, lenderCode: optional(code),
  loanAmountPaise: optional(T.String({ pattern: "^[1-9][0-9]{0,15}$" })), loanPurpose: optional(enumeration(["AGRICULTURE", "OTHER"])),
  parcel: optional(obj({ district: str(60), taluk: str(60), hobli: str(60), village: str(60), surveyNumber: str(20), hissaNumber: str(20) })) });
// The land a case is about is fixed when it is opened.
export const casePatch = T.Object({ ...T.Partial(T.Omit(caseInput, ["parcel"])).properties, refreshPack: optional(T.Boolean()) }, { minProperties: 1, additionalProperties: false });
export const sourceInput = obj({ kind: sourceKind, issuer: str(120), reference: str(100), issuedOn: date, dateText: str(120), version: code });
export const manualSource = obj({ ...sourceInput.properties, pages: T.Integer({ minimum: 1, maximum: 15 }), attested: T.Literal(true) });
export const pointer = obj({ sourceId: id, pageIndex: T.Integer({ minimum: 0, maximum: 14 }), field: optional(code),
  bounds: optional(T.Array(T.Number({ minimum: 0, maximum: 1 }), { minItems: 4, maxItems: 4 }) as unknown as ReturnType<typeof T.Unsafe<[number, number, number, number]>>) });
export const candidate = obj({ fieldCode, original: str(160), pointer });
export const reviewEntry = obj({ ...candidate.properties, state: enumeration(outcomes) });
export const factReview = obj({ entries: T.Array(reviewEntry, { minItems: 1, maxItems: 16 }) });
export const comparableInput = obj({ sourceId: id, locality: id, landType: enumeration(["AGRICULTURAL", "OTHER"]),
  transactionRef: code, group: code, completedOn: date, considerationPaise: paise, extent: str(48), saleKind: enumeration(["COMPLETED", "LISTING"]), related: T.Boolean() });
export const proposalInput = obj({ kind: action, audience, questionCode: question, expiresMinutes: optional(T.Integer({ minimum: 1, maximum: 60 })) });
const decisionReason = enumeration(decisionReasons);
export const decisionInput = obj({ approve: T.Boolean(), digest: sha, reason: optional(decisionReason) });
export const officialInput = obj({ sourceId: id, kind: enumeration(["NOTICE", "REQUEST", "OFFICIAL_STATUS"]),
  disposition: enumeration(["AVAILABLE", "CONFLICT", "UNAVAILABLE"]), timezone: optional(T.Literal("Asia/Kolkata")) });
export const reminderInput = obj({ dueAt: timestamp, label: enumeration(["REVIEW_SOURCE", "RETURN_TO_DESK", "CHECK_STATUS"]) });
const packContact = obj({ name: str(150), walkIn: str(200), hours: str(150) });
const localizedContact = obj({ kn: packContact, en: packContact });
const extraKinds = T.Array(sourceKind, { maxItems: 6, uniqueItems: true });
export const lattice = obj({ version: code, locality: id, validFrom: date, validUntil: date, sourceRef: str(120),
  lender: optional(obj({ code, label: str(100), product: str(100), validUntil: date })),
  allowedActions: T.Array(action, { uniqueItems: true, minItems: 1, maxItems: 2 }),
  sourceMaxDays: T.Integer({ minimum: 1, maximum: 730 }), comparableMaxDays: T.Integer({ minimum: 1, maximum: 730 }),
  officeRoutes: optional(obj({ inherit: localizedContact, sell: localizedContact, borrow: localizedContact })),
  extraEvidence: optional(obj({ inherit: optional(extraKinds), sell: optional(extraKinds), borrow: optional(extraKinds) })),
  fee: optional(obj({ amountPaise: paise, checkedOn: date, sourceRef: str(100) })) });
export const resultsPage = { limit: optional(T.Integer({ minimum: 1, maximum: 50 })), cursor: optional(T.String({ minLength: 20, maxLength: 1400 })) };
export const reviewPage = obj({ locale: optional(locale), revision: optional(positive) });
export const emptyPage = obj(resultsPage);

export const errorSchema = obj({ error: obj({ code, messageKey: str(120), retryable: T.Boolean() }), requestId: id });
export const mutation = obj({ id, status: code, version: optional(positive), revision: optional(positive), digest: optional(sha),
  approvalId: optional(id), receiptKey: optional(code), count: optional(T.Integer({ minimum: 0 })) });
export const contact = obj({ name: str(500), walkIn: str(500), hours: str(500) });
export const helpView = obj({ locality: id, version: code, checkedOn: date, state: enumeration(["PUBLISHED", "STALE_USE_ALTERNATE"]),
  locale, synthetic: T.Boolean(), walkIn: T.Literal(true), phoneRequired: T.Literal(false), primary: contact, alternate: contact });
export const publicJurisdiction = obj({
  code: T.String({ pattern: "^[A-Z]{2}$" }), name: str(120), kind: enumeration(["STATE", "UNION_TERRITORY"]),
  publicService: T.Literal("SOURCE_DIRECTORY"), syntheticDeskDemo: T.Boolean(),
});
const sourceUrl = T.String({ format: "uri", pattern: "^https://", minLength: 12, maxLength: 400 });
const directoryVersion = {
  country: T.Literal("IN"), version: code, sourcesReviewedOn: date,
  sources: obj({ government: sourceUrl, registration: sourceUrl, landRecords: sourceUrl, legalAid: sourceUrl }),
};
export const publicJurisdictions = obj({ ...directoryVersion, jurisdictions: list(publicJurisdiction, 36) });
export const publicJurisdictionDetail = obj({ ...directoryVersion, jurisdiction: obj({ ...publicJurisdiction.properties,
  links: list(obj({ kind: enumeration(["GOVERNMENT_DIRECTORY", "REGISTRATION", "RECORD_OF_RIGHTS", "CADASTRAL_MAP", "LAND_RECORDS_DEPARTMENT", "LEGAL_AID"]),
    url: sourceUrl, citedBy: sourceUrl, area: optional(str(120)) }), 10),
}) });
export const caseSummary = obj({ id, goal, locale, locality: id, stage, revision: positive, version: positive, updatedAt: timestamp, packVersion: nill(code) });
export const caseRead = obj({ ...caseSummary.properties, purpose, consentVersion: code, sourceCount: T.Integer(), readiness,
  nextActionCode: question, checkedAt: timestamp, help: helpView });
export const paged = <S extends TSchema>(schema: S) => obj({ items: list(schema, 50), cursor: nill(str(1400)), readyAt: timestamp });
const sourceMetadata = obj({ ...sourceInput.properties, id, pages: positive, observedAt: timestamp, checkedAt: timestamp, assurance,
  custody: enumeration(["DESK_TRANSIENT", "STRUCTURED_ONLY"]), sha256: optional(sha) });
export const sourceRead = obj({ source: sourceMetadata, checkedAt: timestamp, candidates: list(candidate) });
export const sourceInventory = obj({ revision: positive, evaluatedAt: timestamp, packVersion: nill(code),
  items: list(obj({ source: sourceMetadata, freshness: enumeration(["CURRENT", "STALE", "PACK_UNAVAILABLE"]),
    reviewedFields: list(obj({ fieldCode, pointer, state: enumeration(outcomes), reason: code })) }), 32) });
export const landLawResponse = obj({
  jurisdiction: code, goal: enumeration(["inherit", "sell", "borrow", "keep"]), sourceCheckedOn: date,
  coverage: enumeration(["SELECTED_CENTRAL_AND_KARNATAKA", "SELECTED_CENTRAL_AND_LOCAL", "SELECTED_CENTRAL_ONLY", "NO_COVERAGE_FOR_GOAL"]),
  status: T.Literal("SOURCE_REFERENCE_ONLY"),
  applicability: str(500), history: str(500),
  sourceDirectory: list(obj({ id, kind: code, url: sourceUrl }), 20),
  corpus: obj({
    sources: list(obj({ id, status: code, indexedSegments: T.Integer({ minimum: 0 }) }), 20),
    matches: list(obj({ id, kind: code, sourceUrl, status: code }), 10),
  }),
  items: list(obj({ id, jurisdiction: enumeration(["IN", "KA", "AP", "KL", "TN", "TS", "PY"]), title: str(120), court: optional(str(120)),
    authorityType: enumeration(["LEGISLATION", "JUDGMENT"]), sections: list(str(25), 10),
    sourceUrl, use: str(500), check: str(500) }), 15),
});
export const finding = obj({ findingId: str(8000), fieldCode, state: T.Literal("UNRESOLVED"), reason: code, blocking: T.Literal(true),
  sources: list(obj({ original: str(160), pointer, reason: code })) });
export const findingRead = obj({ revision: positive, checkedAt: timestamp, items: list(finding) });
export const checklistView = obj({ goal, questionCode: question, checkedAt: timestamp, packVersion: nill(code),
  readiness, items: list(obj({ code, state: code, sourceIds: list(id) })), lender: optional(lattice.properties.lender) });
const valuationBase = { id, checkedAt: timestamp, methodVersion: code, packVersion: nill(code), reviewedRevision: positive,
  sourceRefs: list(id), basis: T.Literal("INDICATIVE_COMPLETED_SALES"), environment: enumeration(["SYNTHETIC", "AUTHORIZED_DESK"]) };
export const valuation = T.Union([
  obj({ ...valuationBase, status: T.Literal("ABSTAINED"), reason: code, nextActionCode: code }),
  obj({ ...valuationBase, status: T.Literal("RANGE"), currency: T.Literal("INR"), unit: T.Literal("PAISE"), minPaise: str(50), maxPaise: str(50),
    count: positive, confidence: enumeration(["LOW", "MODERATE"]), method: enumeration(["MIN_MAX", "P10_P90"]), sampledFrom: date, sampledTo: date,
    label: optional(T.Literal("INDICATIVE_REGISTERED_PRICE_RANGE")), cvBasisPoints: optional(T.Integer({ minimum: 0 })), guidanceValuePaise: optional(str(50)),
    likelyBelowMarket: optional(T.Boolean()) }),
]);
const guidanceReading = obj({ original: str(160), pointer, state: enumeration(outcomes), checkedAt: timestamp });
const guidance = obj({
  locale,
  actions: list(obj({
    code, state: code, desk: enumeration(["REVENUE", "REGISTRATION", "SURVEY", "LENDER"]), deskLabel: str(120),
    question: str(400), reasonText: str(400), sourceKind: nill(sourceKind), field: nill(fieldCode), itemLabel: nill(str(120)),
    evidence: list(obj({ id, kind: sourceKind, issuer: str(120), issuedOn: date, checkedAt: timestamp,
      freshness: enumeration(["CURRENT", "STALE", "UNKNOWN"]) })),
    readings: list(obj({ original: str(160), pointer, reason: code }), 128),
  })),
  inheritance: nill(obj({ recordedHolders: list(guidanceReading, 128), declaredRelationships: list(guidanceReading, 128) })),
});
const borrowingValuation = nill(T.Union([
  obj({ status: enumeration(["NOT_EVALUATED", "RECHECK_REQUIRED", "NUMERIC_RELEASE_PAUSED"]), result: T.Null() }),
  obj({ status: T.Literal("EVALUATED"), result: valuation, advice: nill(obj({ reasonText: str(400), question: str(400) })) }),
]));
export const checklistRead = obj({ revision: positive, ...checklistView.properties, guidance, borrowingValuation });
export const explanationView = obj({ revision: positive, locale, readiness, checkedAt: timestamp, approvedOffice: nill(contact), lines: list(obj({
  messageId: str(120), locale, state: code, reason: code, uncertainty: code, lineText: str(600), sourceRefs: list(id),
  nextActionCode: question, audioAssetId: nill(id), readBack: T.Boolean(), redactionScope: code, order: T.Integer({ minimum: 0 }),
})), assistance: obj({ oneItemAtATime: T.Boolean(), repeat: T.Boolean(), pause: T.Boolean(), readBack: str(400), teachBack: str(400), noPhone: str(400) }),
help: helpView, guidance, borrowingValuation });
const report = obj({ locale, title: str(200), subheading: str(500), sections: list(obj({ heading: str(300), lines: list(str(750), 120) })),
  footer: str(400) });
const packetProjection = obj({ kind: T.Literal("ADVISORY_PACKET"), audience, locale, preparedAt: timestamp, revision: positive, template: code,
  nextStep: optional(obj({ code, desk: code, deskLabel: str(120), question: str(400) })),
  packVersion: nill(code), readiness, help: helpView, approvedOffice: nill(contact), sources: list(obj({ id, kind: sourceKind, issuer: str(120), issuedOn: date, dateText: str(120),
    checkedAt: timestamp, assurance, reference: optional(str(100)) })), findings: list(finding),
  verifiedFacts: list(obj({ fieldCode, original: str(160), pointer, checkedAt: timestamp, value: obj({
    type: enumeration(["TEXT", "PARCEL", "AREA"]), canonical: str(200), unit: optional(T.Literal("ACRE")),
  }) })), valuation: nill(valuation), report });
export const proposalView = obj({ id, caseId: id, revision: positive, packVersion: code, proposer: id, kind: action, audience, questionCode: question,
  purpose, locality: id, expiresAt: timestamp, digest: sha, createdAt: timestamp, projection: optional(packetProjection) });
export const packet = obj({ id, contentHash: sha, approvalId: id, issuedAt: timestamp, projection: packetProjection, localReceipt: obj({
  kind: T.Literal("LOCAL_DESK_RECEIPT"), issuedAt: timestamp, recordId: id, locale, label: str(120),
}) });
export const caseRecords = paged(obj({
  id, kind: action, audience, revision: positive, historical: T.Boolean(), createdAt: timestamp, expiresAt: timestamp,
  decision: enumeration(["PENDING", "APPROVED", "REJECTED"]), decidedAt: nill(timestamp),
  decisionReason: nill(decisionReason), reviewedDigest: nill(sha),
  packet: nill(obj({ id, issuedAt: timestamp, contentHash: sha, status: enumeration(["AVAILABLE", "REVIEW_REQUIRED"]) })),
  sandbox: nill(obj({ id, environment: T.Literal("SANDBOX"), storedStatus: actionState, receivedAt: nill(timestamp) })),
}));
export const sandboxTask = obj({ actionId: id, questionCode: question, locality: id, packVersion: code, expiresAt: timestamp,
  environment: T.Literal("SANDBOX"), status: actionState });
export const sandboxAction = obj({ ...sandboxTask.properties, receipt: nill(obj({ kind: T.Literal("SANDBOX_ACKNOWLEDGEMENT"), actionId: id, receiptKey: code,
  receivedAt: timestamp, environment: T.Literal("SANDBOX") })) });
const timelineReminder = obj({ id, kind: T.Literal("INTERNAL_REMINDER"), state: code, label: code, internalDueAt: timestamp, createdAt: timestamp, due: T.Boolean() });
const timelineSource = obj({ id, kind: T.Literal("VERIFIED_SOURCE_UPDATE"), eventKind: code, state: code, availability: code, issuer: str(120),
    sourceId: id, sourceVersion: code, sourceDateText: str(120), issuedOn: date, observedAt: timestamp, createdAt: timestamp, checkedAt: nill(timestamp),
    timezone: nill(T.Literal("Asia/Kolkata")), evidence: assurance, nextStep: nill(contact) });
const timelineSandbox = obj({ id, kind: T.Literal("SANDBOX_HANDOFF"), environment: T.Literal("SANDBOX"), status: actionState,
  createdAt: timestamp, expiresAt: timestamp, receipt: nill(obj({ kind: T.Literal("SANDBOX_ACKNOWLEDGEMENT"), receivedAt: timestamp })) });
export const timeline = obj({ ...paged(T.Union([timelineReminder, timelineSource])).properties, help: helpView, nextStep: str(500),
  followUp: obj({ nextReminder: nill(timelineReminder), latestVerifiedSource: nill(timelineSource), latestSandboxHandoff: nill(timelineSandbox) }) });
export const job = obj({ id, kind: T.Literal("SOURCE_IMPORT"), status: code, submittedAt: timestamp, sourceId: nill(id), error: nill(code),
  extractionIncomplete: optional(nill(T.Boolean())),
  coverage: optional(nill(obj({ pages: list(obj({ pageIndex: T.Integer({ minimum: 0, maximum: 14 }), textRead: T.Boolean(),
    ocr: enumeration(["COMPLETED", "SKIPPED_TEXT_FIELDS_FOUND", "SKIPPED_LIMIT"]), contrastRecovery: optional(T.Boolean()) }), 15), candidatesTruncated: T.Boolean() }))),
  transientCandidates: list(candidate, 30) });
export const agentRun = obj({ id, revision: positive, goal, state: code, expiresAt: timestamp, steps: list(code, 5),
  sourceIds: list(id), packVersion: nill(code), reason: code, nextActionCode: question, provider: code,
  providerEngine: optional(enumeration(["GEMINI", "LYZR"])), providerSuggestion: optional(code), providerMs: optional(T.Integer({ minimum: 0 })), stale: T.Boolean() });
export type Parsed<T extends TSchema> = Static<T>;

