import { Type as T } from "@sinclair/typebox";
import { aliveStates, answerValues, attemptChannels, attemptOutcomes, provenanceSources, channelPlans, contactStatuses, heirLanguages, identityTiers, kins, personFlags, religions, sexes } from "./model.js";
import { code, date, enumeration, id, list, obj, optional, pointer, positive, str, timestamp } from "./schema.js";

/** Display tokens only ("H1".."H999"); real names never enter case data (spec §4.1). */
export const token = T.String({ pattern: "^H[1-9][0-9]{0,2}$" });
const kin = enumeration(kins), sex = enumeration(sexes), alive = enumeration(aliveStates);
const unknownable = <const Z extends readonly string[]>(values: Z) => optional(enumeration(values));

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
  contactStatus: optional(enumeration(contactStatuses)), heard: optional(T.Boolean()), handedOff: optional(T.Boolean()),
  attempts: optional(list(obj({ id, channel: enumeration(attemptChannels), outcome: enumeration(attemptOutcomes), scheduledAt: timestamp }), 100)) }), 40) });
export const visitInput = obj({ found: T.Boolean(), geoHash: T.String({ pattern: "^[0-9b-hjkmnp-z]{5,9}$" }), photoSha256: T.String({ pattern: "^[a-f0-9]{64}$" }), heirCodeOk: T.Boolean() });
const attemptToken = T.String({ pattern: "^[A-Za-z0-9_-]{16,128}$" });
export const gatherInput = obj({ attemptToken, digits: optional(T.String({ pattern: "^[0-9*#]{1,4}$" })), spoken: optional(T.Boolean()) });
export const gatherReply = obj({ prompt: code, done: T.Boolean() });
export const statusInput = obj({ attemptToken, status: enumeration(["completed", "no-answer", "busy", "failed"]) });
export const smsStatusInput = obj({ attemptToken, status: enumeration(["delivered", "undelivered"]) });
export const inboundInput = obj({ from: T.String({ minLength: 6, maxLength: 20, pattern: "^[0-9+()\\s.-]+$" }), org: id, kind: enumeration(["MISSED_CALL", "OPT_OUT"]) });
export const taskInput = obj({ kind: enumeration(["LADDER", "CALLBACK"]), org: id, caseId: id, personId: id, attemptId: optional(id), at: timestamp });
export const ok = obj({ ok: T.Boolean() });

const answer = obj({ itemCode: enumeration(["ANYONE_MISSING", "ANYONE_WRONG", "RELINQUISH_WISH"]), value: enumeration(answerValues) });
export const inPersonInput = obj({ personId: id, answers: list(answer, 3), heirCodeOk: T.Boolean(), referee: T.Boolean(), consent: T.Boolean() });
export const spokenReviewInput = obj({ answers: list(answer, 3) });
export const statementList = obj({ checkedAt: timestamp, items: list(obj({ id, version: positive, channel: code, status: code, againstInterest: T.Boolean(),
  noLegalEffectNote: T.Boolean(), answers: list(obj({ itemCode: code, mode: code, value: code }), 3), identityTierAtTime: code,
  leafIndex: T.Integer({ minimum: 0 }), leafHash: T.String({ pattern: "^[a-f0-9]{64}$" }), createdAt: timestamp }), 100) });
export const readbackInput = obj({ from: T.String({ minLength: 6, maxLength: 20, pattern: "^[0-9+()\\s.-]+$" }), org: id, code: T.String({ minLength: 10, maxLength: 14, pattern: "^[0-9A-Za-z*~$=-]+$" }) });
export const readbackReply = obj({ found: T.Boolean(), recordedAt: optional(timestamp), status: optional(code), items: optional(list(obj({ itemCode: code, value: code }), 3)) });
const hash = T.String({ pattern: "^[a-f0-9]{64}$" });
export const treeHead = obj({ size: positive, rootHash: hash, at: timestamp, kmsKeyVersion: code, signature: T.String({ maxLength: 200 }), publicKey: T.String({ maxLength: 400 }) });
export const inclusion = obj({ index: T.Integer({ minimum: 0 }), size: positive, leafHash: hash, rootHash: hash, proof: list(hash, 64) });
export const witnessInput = obj({ witness: code, size: positive, rootHash: hash });
