import { Type as T, type Static, type TSchema } from "@sinclair/typebox";
import { intendedUses } from "../domain/scriptLint.js";

export const agentKeys = ["doc_reader_assist", "objector", "referral_drafter", "staff_explainer", "script_checker"] as const;
export type AgentKey = typeof agentKeys[number];

const lit = <const Z extends readonly string[]>(values: Z) => T.Union(values.map(value => T.Literal(value))) as unknown as TSchema & { static: Z[number] };
const token = T.String({ pattern: "^H[1-9][0-9]{0,2}$" });
const text = (max: number) => T.String({ maxLength: max });
const closed = <P extends Record<string, TSchema>>(props: P) => T.Object(props, { additionalProperties: false });

const fields = ["PARCEL", "EXTENT", "HOLDER", "VILLAGE", "RELATIONSHIP", "ENCUMBRANCE", "BOUNDARY"] as const;
export const objectorCodes = ["MISSING_DAUGHTER_BRANCH", "PREDECEASED_BRANCH_UNASKED", "WIDOW_UNLISTED", "SINGLE_SOURCE_NUMBER", "SAME_DAY_CONFIRMATIONS", "GRANT_OR_TRUST_LAND",
  "LINEAGE_GAP", "DEATH_CLAIM_UNVERIFIED", "GUARDIAN_CONFLICT", "EXISTING_CHARGE", "PERSONAL_LAW_REVIEW", "DOCUMENT_MISSING", "OTHER"] as const;
export const nextActionCodes = ["VISIT_IN_PERSON", "REQUEST_ALT_NUMBER", "SEND_LETTER", "ASK_OPEN_QUESTION", "REFER_DLSA", "REFER_ADVOCATE", "WAIT_CALLBACK", "REQUEST_VA_NOTICE"] as const;
export const scriptViolationCodes = ["ASKS_CONSENT_TO_TRANSFER", "ASKS_SHARE_CLAIM", "ASKS_MONEY_OR_OTP", "MISSING_DPDP_NOTICE", "MISSING_OPT_OUT", "NAMES_RELATIVE", "COMPUTES_DEADLINE", "TOO_LONG", "UNCLEAR"] as const;

/** What each agent may send back. The server validates every response against these, and enums are the only way a code reaches the app. */
export const outputs = {
  doc_reader_assist: closed({
    candidates: T.Array(closed({ field: lit(fields), original: text(120), lineNo: T.Integer({ minimum: 0, maximum: 5000 }), confidence: lit(["LOW", "MEDIUM"] as const) }), { maxItems: 50 }),
    unreadable: T.Array(closed({ lineNo: T.Integer({ minimum: 0, maximum: 5000 }), reason: text(80) }), { maxItems: 50 }) }),
  objector: closed({ findings: T.Array(closed({ code: lit(objectorCodes), persons: T.Array(token, { maxItems: 40 }), explanation: text(240), kbRefs: T.Array(text(80), { maxItems: 10 }) }), { maxItems: 30 }) }),
  referral_drafter: closed({ draftKn: text(1200), draftEn: text(1200), missingInfo: T.Array(text(120), { maxItems: 10 }), disclaimer: T.Literal("INFORMATION_NOT_LEGAL_ADVICE") }),
  staff_explainer: closed({ summaryEn: text(600), summaryKn: text(600),
    nextActions: T.Array(closed({ code: lit(nextActionCodes), persons: T.Array(token, { maxItems: 40 }) }), { maxItems: 20 }) }),
  script_checker: closed({ violations: T.Array(closed({ code: lit(scriptViolationCodes), detail: text(200) }), { maxItems: 20 }), plainerKn: text(400) }),
} as const satisfies Record<AgentKey, TSchema>;

/** What each agent is given. Case-derived inputs are built by the server from tokens; none carries a name, number or address. */
export const inputs = {
  doc_reader_assist: closed({ sourceKind: T.String({ maxLength: 40 }), pageIndex: T.Integer({ minimum: 0, maximum: 14 }), expectedFields: T.Array(lit(fields), { maxItems: 7 }),
    ocrLines: T.Array(closed({ lineNo: T.Integer({ minimum: 0, maximum: 5000 }), text: text(300) }), { maxItems: 300 }) }),
  objector: T.Unknown(),
  referral_drafter: closed({ purpose: lit(["OBJECTION_DRAFT", "DLSA_SUMMARY"] as const), heirWords: text(2000), officialNoticeDateText: T.Optional(text(40)),
    personToken: T.Optional(token) }),
  staff_explainer: T.Unknown(),
  script_checker: closed({ templateId: T.String({ maxLength: 60 }), lang: lit(["kn", "en"] as const), text: text(1200), intendedUse: lit(intendedUses) }),
} as const satisfies Record<AgentKey, TSchema>;

export type AgentOutput<K extends AgentKey> = Static<typeof outputs[K]>;

/** Responsible-AI banned phrases, checked again on the server because the platform filter is not ours. */
export const bannedOutput = /share is|you will get|agree to transfer|give up your share|\bvaluation\b|market value|\bOTP\b|aadhaar number|deadline is/i;
