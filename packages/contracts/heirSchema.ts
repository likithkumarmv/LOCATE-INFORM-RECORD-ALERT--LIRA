import { Type as T } from "@sinclair/typebox";
import { inputs as aiInputs } from "./aiSchemas.js";
import { intendedUses } from "../domain/scriptLint.js";
import { landTypes, aliveStates, answerValues, attemptChannels, attemptOutcomes, provenanceSources, channelPlans, contactStatuses, heirLanguages, identityTiers, kins, personFlags, religions, sexes } from "./model.js";
import { code, date, enumeration, id, list, obj, optional, pointer, positive, str, timestamp } from "./schema.js";

/** Display tokens only ("H1".."H999"); real names never enter case data (spec §4.1). */
export const token = T.String({ pattern: "^H[1-9][0-9]{0,2}$" });
const kin = enumeration(kins), sex = enumeration(sexes), alive = enumeration(aliveStates);
const unknownable = <const Z extends readonly string[]>(values: Z) => optional(enumeration(values));

export const addPersonInput = obj({ kin: enumeration(["CHILD", "SPOUSE", "PARENT", "SIBLING"]), sex: enumeration(["F", "M", "OTHER", "UNKNOWN"]),
  alive: enumeration(["ALIVE", "REPORTED_DECEASED", "DEATH_VERIFIED", "UNKNOWN"]), language: enumeration(["kn", "en", "ta", "te", "mr", "ur", "tcy", "kok", "lmn", "OTHER"]),
  through: optional(T.String({ pattern: "^H[1-9][0-9]{0,2}$" })), minor: T.Boolean(), elderly: T.Boolean(), ownPhone: T.Boolean() });
export const familyIntake = obj({
  deceasedSex: sex,
  applicantChildLabels: optional(T.Array(str(60), { maxItems: 20 })),
  people: T.Array(obj({
    token, kin, via: optional(token), sex, alive, label: str(60), minor: T.Boolean(), guardian: optional(token),
    isApplicant: T.Boolean(), language: enumeration(heirLanguages), ownPhone: T.Boolean(), elderly: T.Boolean(),
  }), { minItems: 1, maxItems: 40 }),
});
export const familyAnswers = obj({
  religion: optional(enumeration(religions)), deceasedSex: optional(sex),
  acquisition: unknownable(["ANCESTRAL", "SELF_ACQUIRED", "INHERITED_FROM_PARENT", "INHERITED_FROM_HUSBAND", "UNKNOWN"]),
  priorPartition: unknownable(["NONE", "REGISTERED", "DECREED", "ORAL", "UNKNOWN"]),
  deathDate: optional(date), will: unknownable(["YES", "NO", "UNKNOWN"]), remarriageOrAdoption: unknownable(["YES", "NO", "UNKNOWN"]),
  muslimSchool: unknownable(["HANAFI", "SHAFII", "SHIA", "OTHER", "UNKNOWN"]),
  daughters: optional(T.Record(id, obj({ aliveOn20050909: unknownable(["YES", "NO", "UNKNOWN"]), marriedBefore19940730: unknownable(["YES", "NO", "UNKNOWN"]) }))),
});
export const siblingListInput = obj({ labels: T.Array(str(60), { maxItems: 20 }), unprimed: T.Literal(true) });
export const deathClaimInput = obj({ certificate: optional(pointer), certificateVerified: T.Boolean(), triedOwnNumber: T.Boolean(), triedSpouse: T.Boolean(), triedChildren: T.Boolean() });

export const personView = obj({
  id, displayToken: token, relation: obj({ kin, via: optional(id), label: str(60), claim: code }), branchOf: optional(id),
  sexReported: sex, alive, minor: T.Boolean(), isApplicant: T.Boolean(), protected: T.Boolean(), language: optional(enumeration(heirLanguages)),
  // Optional because a protected heir's contact state is projected away for all but central staff (V8).
  channelPlan: optional(enumeration(channelPlans)), contactStatus: optional(enumeration(contactStatuses)), identityTier: optional(enumeration(identityTiers)),
  heardAt: optional(timestamp), dnc: T.Boolean(), flags: optional(list(enumeration(personFlags), 12)), version: positive,
});
export const personList = obj({ items: list(personView, 40), checkedAt: timestamp });
export const rulesResult = obj({
  revision: positive, checkedAt: timestamp,
  contactList: list(obj({ personId: id, token, basis: list(code, 12) }), 40),
  openQuestions: list(T.String({ pattern: "^[A-Z0-9_]+(:[A-Za-z0-9_-]+)?$" }), 60),
  routing: list(code, 20),
  flags: list(obj({ id, kind: enumeration(personFlags), persons: list(id, 40), raisedBy: code, closed: T.Boolean() }), 60),
});

export const contactInput = obj({ kind: enumeration(["MOBILE", "LANDLINE", "WHATSAPP"]), value: T.String({ minLength: 6, maxLength: 20, pattern: "^[0-9+()\\s.-]+$" }),
  source: enumeration(provenanceSources), byToken: optional(token) });
export const contactList = obj({ checkedAt: timestamp, items: list(obj({ id, kind: code, masked: T.String({ maxLength: 12 }), sources: list(code, 20),
  counts: T.Boolean(), blocked: T.Boolean(), blockReason: optional(code) }), 50) });

export const outreachView = obj({ checkedAt: timestamp, items: list(obj({ personId: id, token, protected: T.Boolean(),
  contactStatus: optional(enumeration(contactStatuses)), heard: optional(T.Boolean()), handedOff: optional(T.Boolean()), next: optional(obj({ code, at: optional(timestamp) })),
  attempts: optional(list(obj({ id, channel: enumeration(attemptChannels), outcome: enumeration(attemptOutcomes), scheduledAt: timestamp,
    deliveryUncertain: optional(T.Boolean()), providerReference: optional(T.String({ maxLength: 100 })),
    deliveryConflict: optional(obj({ recorded: enumeration(["DELIVERED", "UNDELIVERED", "NOT_SENT"]), provider: enumeration(["DELIVERED", "UNDELIVERED"]) })) }), 100)) }), 40) });
export const reconcileCallInput = obj({ outcome: enumeration(["FAILED", "NO_ANSWER", "BUSY", "COMPLETED"]) });
export const reconcileSmsInput = obj({ outcome: enumeration(["DELIVERED", "UNDELIVERED", "NOT_SENT"]) });
export const visitInput = obj({ found: T.Boolean(), geoHash: T.String({ pattern: "^[0-9b-hjkmnp-z]{5,9}$" }), photoSha256: T.String({ pattern: "^[a-f0-9]{64}$" }), heirCodeOk: T.Boolean() });
const attemptToken = T.String({ pattern: "^[A-Za-z0-9_-]{16,128}$" });
export const gatherInput = obj({ attemptToken, digits: optional(T.String({ pattern: "^[0-9*#]{1,4}$" })), spoken: optional(T.Boolean()) });
export const gatherReply = obj({ prompt: code, done: T.Boolean(), answers: optional(obj({ missing: code, wrong: code })),
  family: optional(obj({ sons: T.Integer(), daughters: T.Integer(), spouses: T.Integer(), others: T.Integer() })) });
export const statusInput = obj({ attemptToken, status: enumeration(["completed", "no-answer", "busy", "failed"]) });
export const smsStatusInput = obj({ attemptToken, status: enumeration(["delivered", "undelivered"]) });
export const inboundInput = obj({ from: T.String({ minLength: 6, maxLength: 20, pattern: "^[0-9+()\\s.-]+$" }), org: id, kind: enumeration(["MISSED_CALL", "OPT_OUT"]) });
export const taskInput = obj({ kind: enumeration(["LADDER", "CALLBACK"]), org: id, caseId: id, personId: id, attemptId: optional(id), at: timestamp });
export const ok = obj({ ok: T.Boolean() });

const answer = obj({ itemCode: enumeration(["ANYONE_MISSING", "ANYONE_WRONG", "RELINQUISH_WISH"]), value: enumeration(answerValues) });
export const inPersonInput = obj({ personId: id, answers: list(answer, 3), heirCodeOk: T.Boolean(), referee: T.Boolean(), refereeName: optional(T.String({ minLength: 2, maxLength: 80 })), consent: T.Boolean() });
export const spokenReviewInput = obj({ answers: list(answer, 3) });
export const statementList = obj({ checkedAt: timestamp, items: list(obj({ id, version: positive, channel: code, status: code, againstInterest: T.Boolean(),
  noLegalEffectNote: T.Boolean(), answers: list(obj({ itemCode: code, mode: code, value: code }), 3), identityTierAtTime: code,
  leafIndex: T.Integer({ minimum: 0 }), leafHash: T.String({ pattern: "^[a-f0-9]{64}$" }), createdAt: timestamp, awaitingSecondPerson: optional(T.Boolean()) }), 100) });
export const readbackInput = obj({ from: T.String({ minLength: 6, maxLength: 20, pattern: "^[0-9+()\\s.-]+$" }), org: id, code: T.String({ minLength: 10, maxLength: 14, pattern: "^[0-9A-Za-z*~$=-]+$" }) });
export const readbackReply = obj({ found: T.Boolean(), recordedAt: optional(timestamp), status: optional(code), items: optional(list(obj({ itemCode: code, value: code }), 3)) });
const hash = T.String({ pattern: "^[a-f0-9]{64}$" });
export const treeHead = obj({ size: positive, rootHash: hash, at: timestamp, kmsKeyVersion: code, signature: T.String({ maxLength: 200 }), publicKey: T.String({ maxLength: 400 }) });
export const inclusion = obj({ index: T.Integer({ minimum: 0 }), size: positive, leafHash: hash, rootHash: hash, proof: list(hash, 64) });
export const witnessInput = obj({ witness: code, size: positive, rootHash: hash });

// ---------- M5: readiness, two-person rules, freeze, referrals ----------
const reason = T.String({ pattern: "^[A-Z0-9_]+(:[A-Za-z0-9_-]+)?$" });
export const readinessView = obj({ state: enumeration(["COMPLETE", "INCOMPLETE"]), reasons: list(reason, 200), version: positive, checkedAt: timestamp });
export const closeFlagInput = obj({ reason: code });
export const identityInput = obj({ tier: enumeration(identityTiers.filter(tier => tier !== "NONE")) });
export const freezeInput = obj({ reasonCode: code });
export const referralInput = obj({ personId: id, to: enumeration(["DLSA", "TAHSILDAR", "RI", "ADVOCATE_PANEL", "ONE_STOP_CENTRE"]),
  kind: enumeration(["LEGAL_AID", "OBJECTION_HELP", "MEDIATION", "PERSONAL_LAW_REVIEW"]) });
export const evidencePack = obj({ head: treeHead, pending: T.Integer({ minimum: 0 }), footer: T.String({ maxLength: 200 }),
  items: list(obj({ statementId: id, version: positive, status: code, leafIndex: T.Integer({ minimum: 0 }), leafHash: hash, proof: list(hash, 64) }), 500) });

export const approvalList = obj({ checkedAt: timestamp, items: list(obj({ kind: code, target: code, proposedBy: code, proposedAt: timestamp,
  state: enumeration(["PENDING", "APPLIED"]), mine: T.Boolean() }), 200) });

// ---------- M6: alerts ----------
export const officialAlertInput = obj({ kind: enumeration(["OFFICIAL_NOTICE_DATE", "BHOOMI_OUTCOME", "CHARGE_DETECTED"]),
  officialDateText: T.String({ minLength: 1, maxLength: 40 }), outcomeTokens: optional(list(token, 40)),
  unlistedInOutcome: optional(T.Integer({ minimum: 0, maximum: 40 })), noticeName: optional(str(120)) });
export const outbox = obj({ checkedAt: timestamp, items: list(obj({ id: code, personId: id, template: code, channel: enumeration(["SMS", "CALL", "LETTER"]),
  state: enumeration(["QUEUED", "PROVIDER_ACCEPTED", "DELIVERED", "UNDELIVERED", "DELIVERY_UNKNOWN", "NOT_SENT", "SENT", "FAILED", "SUPPRESSED_PROTECTED"]), officialDateText: optional(T.String({ maxLength: 40 })), createdAt: timestamp }), 500) });
export const publicIndex = obj({ items: list(obj({ deceasedName: str(120), village: id, noticeDate: T.String({ maxLength: 40 }) }), 50) });

// ---------- M7: borrow first step, sell checks ----------
export const borrowStep = obj({ step: enumeration(["NOT_BORROW", "ASK_LOAN_AMOUNT", "COLLATERAL_FREE_FARM_LOAN", "LAND_PACKET"]), skipPacket: T.Boolean() });
const yesNo = enumeration(["YES", "NO", "UNKNOWN"]);
export const sellInput = obj({ landType: enumeration(landTypes), ceilingExcess: yesNo, s80Restricted: yesNo, preferentialRight: yesNo, minorHasShare: yesNo, rccmsCasePending: yesNo });
export const sellResult = obj({ label: enumeration(["NOT_READY_RED_FLAG", "NOT_READY_CHECK_PENDING", "NO_RED_FLAG_FOUND"]), red: list(code, 10), unknown: list(code, 10),
  items: list(obj({ code, state: enumeration(["RED", "UNKNOWN", "CLEAR"]) }), 10), checkedAt: timestamp });

// ---------- M8: AI suggestions, M8 scripts ----------
export const aiRequest = T.Union([
  obj({ agent: T.Literal("doc_reader_assist"), input: aiInputs.doc_reader_assist }),
  obj({ agent: T.Literal("referral_drafter"), input: aiInputs.referral_drafter }),
  obj({ agent: T.Literal("objector") }),
  obj({ agent: T.Literal("staff_explainer") }),
]);
export const aiList = obj({ checkedAt: timestamp, items: list(obj({ id, agentKey: code, status: enumeration(["SUGGESTED", "ACCEPTED", "REJECTED", "INVALID"]), output: T.Unknown(), createdAt: timestamp }), 100) });
export const decisionInput = obj({ accept: T.Boolean() });
export const scriptInput = obj({ scriptId: id, lang: enumeration(["kn", "en"]), channel: enumeration(["SMS", "IVR"]), intendedUse: enumeration(intendedUses), text: T.String({ minLength: 1, maxLength: 1200 }) });
export const scriptPublishInput = obj({ version: positive });
export const scriptList = obj({ items: list(obj({ scriptId: id, version: positive, lang: code, channel: code, intendedUse: code, textSha: hash, publishedAt: timestamp }), 200) });

// ---------- M9: payments and ledger ----------
export const paymentInput = obj({ bpl: optional(T.Boolean()), heirWatch: optional(T.Boolean()) });
export const paymentView = obj({ checkedAt: timestamp, items: list(obj({ id, amountPaise: T.String({ maxLength: 16 }), provider: enumeration(["RAZORPAY", "FAKE"]),
  state: enumeration(["CREATED", "PAID", "REFUNDED", "WAIVED"]), waiverReason: optional(enumeration(["WOMAN_HEIR_OPENER", "BPL", "HEIR_WATCH"])) }), 5) });
export const razorpayEvent = T.Object({ event: T.String({ maxLength: 60 }), payload: T.Optional(T.Object({ payment_link: T.Optional(T.Object({ entity: T.Optional(T.Object({ id: T.Optional(T.String({ maxLength: 80 })) }, { additionalProperties: true })) }, { additionalProperties: true })) }, { additionalProperties: true })) }, { additionalProperties: true });
export const ledgerView = obj({ checkedAt: timestamp, totals: list(obj({ operator: T.String({ maxLength: 80 }), amountPaise: T.String({ maxLength: 20 }) }), 100),
  items: list(obj({ id: T.String({ maxLength: 120 }), payer: enumeration(["NEUTRAL_FUND", "APPLICANT"]), kind: code, amountPaise: T.String({ maxLength: 16 }), operatorUid: optional(T.String({ maxLength: 80 })) }), 500) });

// ---------- M10: scheduled jobs ----------
export const jobInput = obj({ org: id });
export const jobResult = obj({ ok: T.Boolean(), size: T.Integer({ minimum: 0 }) });

// ---------- M11: DPDP rights, grievances, metrics ----------
export const dsrInput = obj({ kind: T.Union([T.Literal("ACCESS"), T.Literal("CORRECTION"), T.Literal("ERASURE")]), caseId: id, personId: id, note: T.Optional(str(300)) });
export const dsrClose = obj({ resolution: T.String({ pattern: "^[A-Z_]{3,40}$" }) });
export const dsrView = obj({ id, kind: T.String(), state: T.String(), receivedAt: T.String(), dueBy: T.String(), resolution: T.Union([T.String(), T.Null()]),
  held: T.Optional(obj({ token: T.String(), relation: T.String(), contactStatus: T.String(), contactPointKinds: T.Array(T.String()), erased: T.Boolean() })) });
export const grievanceInput = obj({ channel: T.Union([T.Literal("LINE"), T.Literal("DESK")]),
  category: T.Union([T.Literal("NO_CONTACT"), T.Literal("WRONG_PERSON"), T.Literal("OPERATOR_CONDUCT"), T.Literal("FEE"), T.Literal("DATA_RIGHTS"), T.Literal("OTHER")]), caseId: T.Optional(id), note: T.Optional(str(500)) });
const rate = T.Union([T.Number(), T.Null()]);
export const metricsView = obj({ heirsListed: T.Integer(), notReachedPercent: rate,
  reachBySex: T.Record(T.String(), obj({ people: T.Integer(), reachedPercent: rate })), grievancesOpen: T.Integer(), complaintsByCategory: T.Record(T.String(), T.Integer()) });
export const anomalyView = obj({ sharedNumbers: T.Array(obj({ caseIds: T.Array(id) })), operators: T.Array(obj({ uid: T.String(), people: T.Integer(), notReached: T.Integer() })) });
