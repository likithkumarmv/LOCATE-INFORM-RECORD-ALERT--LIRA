import type { AgentWork } from "./agentWork.js";
import type { Cases } from "./cases.js";
import { disputeSteps } from "../../packages/domain/v2/paperwork.js";
import { askable, guestAnswers, guestRoles, type GuestReply, type Guests } from "./guest.js";
import { stateCodes } from "../../packages/domain/v2/states.js";
import { createHash, timingSafeEqual } from "node:crypto";
import { Type as T, type TSchema } from "@sinclair/typebox";
import * as s from "../../packages/contracts/schema.js";
import { block, LiRAError } from "../../packages/contracts/errors.js";
import { docTypes } from "../../packages/domain/v2/documents.js";
import { simulateTwin, type TwinChange, type TwinGoal } from "../../packages/domain/v2/digitalTwin.js";
import { defects, officeSteps, papers, type Filing } from "../../packages/domain/v2/filing.js";
import { packTypes, type Upgrades } from "./upgrades.js";
import type { Config } from "./config.js";
import type { Outreach } from "./outreach.js";
import type { Ai } from "./ai.js";
import type { MyLand } from "./myland.js";
import { upgradeAgentKeys } from "../../packages/contracts/upgradeAgents.js";

const org = "/v1/orgs/:orgId";
const kase = org + "/cases/:caseId";
const any = T.Unknown();
const closed = <P extends Record<string, TSchema>>(props: P) => T.Object(props, { additionalProperties: false });
const choice = <const Z extends readonly string[]>(values: Z) => T.Union(values.map(value => T.Literal(value))) as unknown as TSchema & { static: Z[number] };
const count = (max: number) => T.Integer({ minimum: 0, maximum: max });
const text = (max: number) => T.String({ minLength: 1, maxLength: max });
const extent = closed({ acres: count(10_000), guntas: count(39), annas: count(15) });
const parcel = { district: text(60), taluk: text(60), hobli: text(60), village: text(60), surveyNumber: text(20), hissaNumber: text(20) };
const image = { base64: T.String({ minLength: 16, maxLength: 2_800_000, pattern: "^[A-Za-z0-9+/=]+$" }), mime: choice(["image/png", "image/jpeg"] as const) };

export const upgradeBodies = {
  profile: closed({ state: s.optional(choice(stateCodes)), scheduledTribe: s.optional(T.Boolean()), landRegistryType: choice(["BHOOMI_RTC", "ESWATHU_GP", "EAASTHI_URBAN", "STATE_ROR"] as const), ulpin: s.optional(T.String({ pattern: "^[A-Za-z0-9]{14}$" })),
    fruitsFarmerId: s.optional(text(30)), agricultural: T.Boolean(), forgerySuspected: T.Boolean(), notarisedRelinquishment: T.Boolean(), willShareOverOneThird: T.Boolean(), deceasedUnmutated: T.Boolean() }),
  spatial: closed({ rtcGross: extent, akarbandGross: extent, kharabAGuntas: count(400_000), kharabBGuntas: count(400_000), hissaDemarcated: T.Boolean(), multiOwner: T.Boolean(),
    soilClass: choice(["DRY", "WET", "GARDEN"] as const), irrigation: choice(["CANAL_PERENNIAL", "BOREWELL", "TANK", "RAINFED"] as const),
    roadAccess: choice(["NH", "SH", "VILLAGE_TAR", "CART_TRACK", "LANDLOCKED"] as const), ptclGrantFlag: T.Boolean(), col11EncumbranceInr: count(2_000_000_000), col12CultivatorMismatch: T.Boolean(),
    eswathuForm: s.optional(choice(["FORM_9_11A", "FORM_11B", "NA_AGRICULTURAL"] as const)),
    dishaankGpsPin: s.optional(closed({ lat: T.Number({ minimum: -90, maximum: 90 }), lng: T.Number({ minimum: -180, maximum: 180 }), accuracyMeters: T.Number({ minimum: 0, maximum: 100_000 }) })),
    parcel: s.optional(closed(parcel)) }),
  approvePrice: closed({ guidancePerAcreInr: T.Integer({ minimum: 1, maximum: 1_000_000_000 }), salesReviewed: s.optional(T.Boolean()) }),
  price: closed({ guidancePerAcreInr: T.Integer({ minimum: 1, maximum: 1_000_000_000 }), guidanceSource: text(160), sales: T.Array(closed({ deedRef: T.String({ pattern: "^[A-Za-z0-9/ .-]{3,40}$" }), date: T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
    acres: count(10_000), guntas: count(39), priceInr: T.Integer({ minimum: 1, maximum: 2_000_000_000 }), related: T.Boolean(), village: s.optional(text(60)), landClass: s.optional(choice(["DRY", "WET", "GARDEN"] as const)), source: s.optional(text(160)) }), { maxItems: 20 }) }),
  filing: closed({ ...Object.fromEntries([...papers, ...officeSteps, ...defects].map(name => [name, s.optional(T.Boolean())])),
    treeAttestationNo: s.optional(text(40)), treeMembers: s.optional(T.Integer({ minimum: 1, maximum: 100 })), ecYears: s.optional(count(60)), earlierSketches: s.optional(count(50)), bankReply: s.optional(choice(["BANK_ACCEPTED", "BANK_ASKED_MORE", "BANK_REFUSED"] as const)), bankNote: s.optional(text(200)), form21Date: s.optional(T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" })), orderDate: s.optional(T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" })) }),
  ocr: closed({ ...image, enhanceFadedScan: s.optional(T.Boolean()) }),
  document: closed({ docType: choice(docTypes), sha256: s.sha, sourceCapture: s.optional(closed({ sha256: s.sha, selectedAt: T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$" }) })), aadhaarMaskingConfirmed: T.Literal(true), sourceReviewConfirmed: s.optional(T.Boolean()), ocrProvider: choice(["GEMINI_VISION_FREE", "MOCK_PRACTICE", "TYPED_BY_STAFF"] as const),
    fields: closed({ membersOnDocument: s.optional(count(60)), unlistedMembers: s.optional(count(60)), kharabBGuntas: s.optional(count(400_000)), col10: s.optional(choice(["NONE", "PTCL_GRANT", "DARKHAST"] as const)),
      col11Liability: s.optional(T.Boolean()), col11CourtStay: s.optional(T.Boolean()), col12Mismatch: s.optional(T.Boolean()) }), note: s.optional(T.String({ maxLength: 600 })) }),
  outcome: closed({ mrNumber: text(40), officialDatePrinted: text(40), officialHeirTokens: T.Array(T.String({ pattern: "^H[1-9][0-9]{0,2}$" }), { maxItems: 40, uniqueItems: true }) }),
  intent: closed({ tier: choice(["TIER_2_BANK_999", "TIER_3_B2G_120"] as const), stage: choice(["RETAINER", "DELIVERY_BALANCE"] as const) }),
  confirm: closed({ txId: s.id, utr: T.String({ pattern: "^[A-Za-z0-9]{8,40}$" }) }),
  audit: closed({ outcome: choice(["CLEARED", "FROZEN_FRAUD_INVESTIGATION"] as const) }),
  watch: closed({ org: s.id, ...parcel, phone: T.String({ minLength: 10, maxLength: 16, pattern: "^[0-9+\\s-]+$" }), preferredLanguage: choice(["kn", "en", "ta", "te", "mr"] as const),
    relationshipClaimed: choice(["DAUGHTER", "SON", "SPOUSE", "MOTHER", "GRANDCHILD", "OTHER"] as const), consent: T.Literal(true) }),
  superflow: closed({ org: s.id, caseId: s.id, decision: choice(["APPROVED", "REJECTED"] as const), executionId: text(80) }),
  fraud: closed({ org: s.id, caseId: s.id, executionId: text(80) }),
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's route helper is generic over its schemas; each body is validated against the schema given here.
type Route = (definition: any, handler: (context: any) => Promise<unknown>) => void;

export function registerUpgradeRoutes(route: Route, upgrades: Upgrades, config: Config, limit: (key: string, maximum: number) => void, outreach: Outreach, ai: Ai, myLand: MyLand, guests: Guests, work: AgentWork, cases: Cases) {
  const b = upgradeBodies;
  route({ method: "GET", path: kase + "/agent-work", summary: "What the case agent did on its last visit", response: any }, async ({ scope }) => work.latest(scope));
  route({ method: "POST", path: kase + "/agent-work", summary: "Let the case agent work through this file; it proposes, people act", body: s.empty, response: any, mutate: true, match: true },
    async ({ scope, write }) => work.run(scope, write));
  route({ method: "GET", path: org + "/today", summary: "The next step for each of my files", response: any }, async ({ scope }) => {
    const mine = (await cases.list(scope, { limit: 30 })).items as { id: string; goal: string; stage: string }[];
    return { items: await work.today(mine.filter(row => !["CLOSED", "WITHDRAWN"].includes(row.stage)).slice(0, 12).map(row => ({ id: row.id, goal: row.goal, scope: { ...scope, id: row.id } }))) };
  });
  route({ method: "GET", path: kase + "/guest-links", summary: "Links given to a bank, advocate or office, and their answers", response: any }, async ({ scope }) => guests.list(scope));
  route({ method: "POST", path: kase + "/guest-links", summary: "Make a 7 day link for one professional", body: closed({ role: choice(guestRoles) }), response: any, mutate: true, match: true, status: 201 },
    async ({ scope, write, body }) => guests.create(scope, write, (body as { role: typeof guestRoles[number] }).role));
  route({ method: "POST", path: kase + "/guest-links/:token/end", summary: "Stop a link working", body: s.empty, response: any, mutate: true, match: true },
    async ({ scope, write, params }) => guests.revoke(scope, write, params.token!));
  route({ method: "GET", path: "/v1/public/guest/:token", public: true, summary: "A file summary without names or numbers", response: any }, async ({ params }) => guests.open(params.token!));
  route({ method: "POST", path: "/v1/public/guest/:token", public: true, summary: "A professional's answer; it never changes a block", response: any,
    body: closed({ answer: choice(guestAnswers), needs: T.Array(choice(askable), { maxItems: 30, uniqueItems: true }), note: T.String({ maxLength: 300 }), highestInr: s.optional(T.Integer({ minimum: 1, maximum: 2_000_000_000 })) }) },
    async ({ params, body }) => guests.reply(params.token!, body as GuestReply));
  const post = (path: string, summary: string, body: TSchema, handler: (context: any) => Promise<unknown>, extra: object = {}) => // eslint-disable-line @typescript-eslint/no-explicit-any
    route({ method: "POST", path, summary, body, response: any, mutate: true, match: true, ...extra }, handler);
  route({ method: "GET", path: kase + "/upgrades", summary: "Land, documents, price, legal gates and holds", response: any }, async ({ scope }) => upgrades.view(scope));
  route({ method: "GET", path: kase + "/collective", summary: "Reviewed shared-source candidates in this organization", response: any }, async ({ scope }) => upgrades.collective(scope));
  post(kase + "/collective/review", "Record a central decision on a reviewed shared-source candidate",
    closed({ candidateId: s.sha, decision: choice(["SHARED_SOURCE_CONFIRMED", "FALSE_MATCH"] as const), note: text(300) }),
    async ({ scope, write, body }) => upgrades.reviewCollective(scope, write, body));
  post(kase + "/impact-measurement", "Record before and after case outcomes for the organization workload view",
    closed({ provenance: choice(["OBSERVED", "SYNTHETIC"] as const), repeatVisitsBefore: count(1000), repeatVisitsAfter: count(1000),
      staffMinutesBefore: count(100000), staffMinutesAfter: count(100000), householdCostBeforeInr: count(1000000),
      householdCostAfterInr: count(1000000), householdTravelMinutesBefore: s.optional(count(100000)),
      householdTravelMinutesAfter: s.optional(count(100000)), note: text(300) }), async ({ scope, write, body }) => upgrades.recordImpact(scope, write, body));
  post(kase + "/office-return", "Record an office return reason for preparation analysis",
    closed({ code: T.String({ minLength: 2, maxLength: 80, pattern: "^[A-Z][A-Z0-9_ -]*$" }),
      provenance: choice(["OBSERVED", "SYNTHETIC"] as const), note: text(300), office: s.optional(text(100)), requirement: s.optional(text(200)) }),
    async ({ scope, write, body }) => upgrades.recordOfficeReturn(scope, write, body));
  post(kase + "/cultivation", "Record a reported cultivation account separately from official ownership",
    closed({ asOf: T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }), description: text(300), source: text(150) }),
    async ({ scope, write, body }) => upgrades.recordCultivation(scope, write, body));
  post(kase + "/impact-second-review", "Independent reviewer checks an observed paired measurement",
    closed({ evidenceReference: text(300) }), async ({ scope, write, body }) => upgrades.verifyImpact(scope, write, body));
  post(kase + "/closure-review", "Record an evidence-bound independent closure review", s.empty, async ({ scope, write }) => upgrades.recordClosure(scope, write));
  post(kase + "/evidence-baseline", "Record evidence fingerprints for subsequent impact alerts", s.empty, async ({ scope, write }) => upgrades.recordEvidence(scope, write));
  route({ method: "POST", path: kase + "/what-if", summary: "Read-only land scenario and goal resolution plan", response: any,
    body: closed({ goal: choice(["MUTATION", "PARTITION", "SALE", "LOAN"] as const), change: T.Union([choice(["CURRENT", "ADD_MISSING_HEIR", "RESOLVE_DOCUMENT_CONFLICT", "CLEAR_CHARGE", "COMPLETE_RECORD_CHECKS"] as const), T.Array(choice(["CURRENT", "ADD_MISSING_HEIR", "RESOLVE_DOCUMENT_CONFLICT", "CLEAR_CHARGE", "COMPLETE_RECORD_CHECKS"] as const), { maxItems: 5, uniqueItems: true })]) }) },
  async ({ scope, body }) => simulateTwin((await upgrades.view(scope)).digitalTwin, body.goal as TwinGoal, body.change as TwinChange));
  post(kase + "/land-profile", "Record land registry facts and legal cautions", b.profile, async ({ scope, write, body }) => upgrades.profile(scope, write, body));
  post(kase + "/state-workflow-review", "Record a reviewer check against sources from this case",
    closed({ state: choice(stateCodes), step: choice(["RECORDS", "SURVEY", "ROUTE"] as const), sourceIds: T.Array(s.id, { minItems: 1, maxItems: 10, uniqueItems: true }) }),
    async ({ scope, write, body }) => upgrades.reviewStateStep(scope, write, body));
  post(kase + "/spatial", "Record RTC and Akarband extents and check the watchlist", b.spatial, async ({ scope, write, body }) => upgrades.spatial(scope, write, body));
  route({ method: "POST", path: kase + "/graph", summary: "Send this family, tokens only, to the Neo4j graph", body: s.empty, response: any }, async ({ scope }) => upgrades.graph(scope));
  post(kase + "/filing", "Record the papers, office steps and title defects seen", b.filing, async ({ scope, write, body }) => upgrades.filing(scope, write, body as Filing));
  post(kase + "/price", "Record the guidance value and local sales used for price readiness", b.price, async ({ scope, write, body }) => upgrades.price(scope, write, body));
  route({ method: "POST", path: kase + "/documents/ocr", summary: "Read the text of a masked record image; nothing is stored", body: b.ocr, response: any, large: true },
    async ({ scope, body }) => upgrades.ocr(scope, body));
  post(kase + "/documents", "Keep the confirmed values of a record and its differences from the declared family", b.document, async ({ scope, write, body }) => upgrades.document(scope, write, body), { status: 201 });
  post(kase + "/partition", "Save a proposal for who would take which part", closed({ parts: T.Array(closed({ token: T.String({ pattern: "^H[1-9][0-9]{0,2}$" }), guntas: T.Number({ minimum: 0, maximum: 400_000 }), where: T.String({ maxLength: 80 }) }), { maxItems: 40 }) }),
    async ({ scope, write, body }) => upgrades.partition(scope, write, body));
  post(kase + "/dispute", "Record a step in a dispute", closed({ step: choice(disputeSteps), date: T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }), note: T.String({ maxLength: 200 }), nextDate: s.optional(T.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" })) }),
    async ({ scope, write, body }) => upgrades.disputeEntry(scope, write, body));
  post(kase + "/price/appraisal", "Take the bank appraiser's lower figure", closed({ replyId: s.id }), async ({ scope, write, body }) => upgrades.appraisal(scope, write, body));
  post(kase + "/price/approve", "A second person confirms the guidance value", b.approvePrice, async ({ scope, write, body }) => upgrades.approvePrice(scope, write, body));
  post(kase + "/holds/:holdId/keep", "Keep a soft watchlist hold after checking it", s.empty, async ({ scope, write, params }) => upgrades.keepHold(scope, write, params.holdId));
  post(kase + "/holds/:holdId/release", "Central or safety staff release a hold", s.empty, async ({ scope, write, params }) => upgrades.releaseHold(scope, write, params.holdId));
  route({ method: "GET", path: kase + "/safety-alerts", summary: "Silent duress alerts for central and safety staff", response: any }, async ({ scope }) => upgrades.safetyAlerts(scope));
  for (const type of packTypes) route({ method: "POST", path: kase + "/dossiers/" + type.toLowerCase().replaceAll("_", "-"), summary: "Seal a printable " + type + " dossier", body: s.empty, response: any, mutate: true },
    async ({ scope, write }) => upgrades.dossier(scope, write, type));
  post(kase + "/official-outcome", "Compare the official owners with the listed heirs", b.outcome, async ({ scope, write, body }) => upgrades.officialOutcome(scope, write, body), { status: 201 });
  route({ method: "GET", path: kase + "/money", summary: "Payment records, neutral fund and operator pay", response: any }, async ({ scope }) => upgrades.money(scope));
  post(kase + "/payments/upi-intent", "Legacy family UPI fee creation is unavailable", b.intent, async () => { throw new LiRAError(410, "FAMILY_PAYMENT_DISABLED"); }, { status: 201 });
  post(kase + "/payments/confirm", "Report, then independently confirm, a bank reference", b.confirm, async ({ scope, write, body }) => upgrades.confirmPayment(scope, write, body));
  post(kase + "/payments/neutral-override", "Let outreach run on the neutral fund", s.empty, async ({ scope, write }) => upgrades.neutralOverride(scope, write));
  post(kase + "/payouts/:payoutId/audit", "Central audit of an operator payout", b.audit, async ({ scope, write, params, body }) => upgrades.auditPayout(scope, write, params.payoutId, body.outcome));
  post(kase + "/fraud-flag", "Operator reports forgery or a bribe attempt", s.empty, async ({ scope, write }) => upgrades.flagFraud(scope, write));

  post(kase + "/persons/:personId/simulate-call", "Start a keypad call in the desk (fictional data only)", s.empty,
    async ({ scope, write, params }) => outreach.simulate(scope, write, params.personId), { status: 201 });
  route({ method: "POST", path: kase + "/simulate-step", summary: "Press a key in a desk call", body: closed({ attemptToken: s.str(200), digits: T.String({ pattern: "^[0-9*]$" }) }), response: any },
    async ({ scope, body }) => outreach.simulateStep(scope, body));

  route({ method: "GET", path: kase + "/missing-heirs", summary: "People spoken of who are not on the family list", response: any }, async ({ scope }) => ai.missingList(scope));
  post(kase + "/missing-heirs", "Read a statement and look for someone left off the list", closed({ namesRemoved: s.optional(T.Boolean()), statement: T.String({ minLength: 10, maxLength: 1500 }), speakerToken: s.optional(T.String({ pattern: "^H[1-9][0-9]{0,2}$" })) }),
    async ({ scope, write, body }) => ai.missingHeirs(scope, write, body), { status: 201 });
  post(kase + "/agents", "Ask an upgrade agent for a suggestion", closed({ agent: choice(upgradeAgentKeys.filter(key => key !== "missing_heir")),
    transcript: s.optional(closed({ heirToken: T.String({ pattern: "^H[1-9][0-9]{0,2}$" }), language: choice(["kn", "en", "ta", "te", "mr"] as const), sttTranscript: text(1500) })) }),
    async ({ scope, write, body }) => ai.suggestUpgrade(scope, write, body.agent, body.transcript), { status: 201 });

  const phone = T.String({ minLength: 10, maxLength: 16, pattern: "^[0-9+\\s-]+$" });
  route({ method: "POST", path: "/v1/public/my-land/code", public: true, summary: "Ring a family member with a one-time code", body: closed({ org: s.id, phone }), response: any },
    async ({ request, body }) => { limit("code:" + request.ip, 6); return myLand.sendCode(body.org, body.phone); });
  route({ method: "POST", path: "/v1/public/my-land/open", public: true, summary: "A family member's own view", body: closed({ org: s.id, phone, code: T.String({ pattern: "^[0-9]{6}$" }) }), response: any },
    async ({ request, body }) => { limit("open:" + request.ip, 20); return myLand.open(body.org, body.phone, body.code); });
  route({ method: "POST", path: "/v1/public/my-land/concern", public: true, summary: "A family member reports a problem or objects",
    body: closed({ org: s.id, token: T.String({ pattern: "^[a-f0-9]{64}$" }), caseId: s.id, concern: choice(["MISSING", "WRONG", "OBJECT"] as const) }), response: any },
    async ({ request, body }) => { limit("concern:" + request.ip, 6); return myLand.raise(body.org, body.token, body.caseId, body.concern); });

  route({ method: "POST", path: "/v1/public/watchlist", public: true, summary: "Watch a survey number without signing in", body: b.watch, response: any },
    async ({ request, body }) => { limit("watch:" + request.ip, 6); const { org: orgId, ...rest } = body; return upgrades.watch(orgId, rest); });
  route({ method: "GET", path: "/v1/public/test-pay/:token", public: true, summary: "A test payment's amount and state", response: any },
    async ({ params }) => upgrades.testPayment(params.token!));
  route({ method: "POST", path: "/v1/public/test-pay/:token", public: true, summary: "Finish a test payment; no money moves", body: closed({ outcome: choice(["SUCCESS", "FAILURE"] as const) }), response: any },
    async ({ params, body }) => upgrades.testPay(params.token!, (body as { outcome: "SUCCESS" | "FAILURE" }).outcome));
  route({ method: "GET", path: "/v1/public/verify/:hash", public: true, summary: "Check a sealed dossier; no personal data", response: any },
    async ({ params }) => upgrades.verify(params.hash));

  const secret = (given: unknown, expected: string | undefined) => {
    if (!expected) throw block("WEBHOOK_NOT_CONFIGURED");
    const hash = (value: string) => createHash("sha256").update(value).digest();
    if (!timingSafeEqual(hash(String(given ?? "")), hash(expected))) throw new LiRAError(401, "WEBHOOK_UNVERIFIED");
  };
  for (const [path, body] of [["superflow-resolved", b.superflow], ["superflow-fraud-hold", b.fraud]] as const) {
    route({ method: "POST", path: "/v1/webhooks/lyzr/" + path, public: true, summary: "Lyzr SuperFlow " + path, body, response: any }, async ({ request, body: given }) => {
      secret(request.headers["x-lyzr-callback-secret"], config.callbackSecret);
      return upgrades.superflow(given.org, given.caseId, given.decision ?? "FRAUD_HOLD", given.executionId);
    });
  }
}
