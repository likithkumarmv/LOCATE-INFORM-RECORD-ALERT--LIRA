import assert from "node:assert/strict";
import { test } from "node:test";
import { familyFixtures, person } from "../fixtures/families.js";
import { deathClaim } from "../packages/domain/deathClaim.js";
import { siblingCompare } from "../packages/domain/siblingCompare.js";
import { judge } from "../packages/domain/statements.js";
import { readiness, sameDayPatterns } from "../packages/domain/readiness.js";
import { scriptLint, type LintInput } from "../packages/domain/scriptLint.js";
import sharp from "sharp";
import { blackOut, hasAadhaar, maskAadhaar, verhoeff } from "../packages/evidence/redact.js";
import { redactForAi } from "../packages/domain/aiRedact.js";
import { createHash, createSign, createVerify, generateKeyPairSync, randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../apps/api/config.js";
import { CloudTasksQueue, KmsLogSigner, kmsContactKeys, wrapNewDek, type KmsClient } from "../apps/api/adapters/gcp.js";
import { LocalContactKeys } from "../apps/api/adapters/keys.js";
import { LocalLogSigner } from "../apps/api/adapters/signer.js";
import { MemoryTaskQueue } from "../apps/api/adapters/tasks.js";
import { Files } from "../apps/api/files.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { assertProductionAdapters } from "../apps/api/live.js";
import type { ContactAttempt, Person } from "../packages/contracts/model.js";
import { succession } from "../packages/domain/succession.js";
import { defaultLadder, nextAction } from "../packages/domain/outreach.js";

test("fast demo only removes the first-call wait after an unsent heads-up", () => {
  const now = "2026-12-19T08:30:00.000Z";
  const heir = { ...person("H1", "CHILD", "F"), ladder: { startedAt: now, spentPaise: 25, fastDemoFirstCall: true as const } };
  const sms: ContactAttempt = { id: "sms", personId: heir.id, channel: "SMS_HEADSUP", scheduledAt: now, outcome: "NOT_SENT", preConsent: true, costPaise: 25 };
  const input = { person: heir, attempts: [sms], hasNumber: true, consented: false, now, settings: { ...defaultLadder, headsUpMinutes: 1, retryMinutes: 2 } };
  assert.deepEqual(nextAction(input), { kind: "PUSH_CALL", at: now });
  assert.deepEqual(nextAction({ ...input, attempts: [{ ...sms, outcome: "DELIVERED" }] }), { kind: "PUSH_CALL", at: "2026-12-19T08:31:00.000Z" });
  assert.deepEqual(nextAction({ ...input, person: { ...heir, ladder: { startedAt: now, spentPaise: 25 } } }), { kind: "PUSH_CALL", at: "2026-12-19T08:31:00.000Z" });
  const call: ContactAttempt = { ...sms, id: "call", channel: "PUSH_CALL", outcome: "NO_ANSWER" };
  assert.deepEqual(nextAction({ ...input, attempts: [sms, call] }), { kind: "PUSH_CALL", at: "2026-12-19T08:32:00.000Z" });
  assert.notEqual(nextAction({ ...input, attempts: [sms, call, { ...call, id: "retry" }] }).kind, "PUSH_CALL");
  assert.notEqual(nextAction({ ...input, person: { ...heir, protected: true } }).kind, "PUSH_CALL");
});

const tokens = (result: ReturnType<typeof succession>) => result.contactList.map(row => row.token);

test("T40/V1 over-inclusive contact list across 30 families, never a share or an exclusion", () => {
  for (const family of familyFixtures) {
    const result = succession(family.people, family.deceasedSex, family.answers);
    const listed = tokens(result);
    for (const token of family.mustContact) assert(listed.includes(token), family.id + " must list " + token + " got " + listed.join(","));
    for (const token of family.mustNotContact) assert(!listed.includes(token), family.id + " must not list " + token);
    assert.doesNotMatch(JSON.stringify(result), /share|fraction|portion|exclud|entitle|percent/i, family.id);
    assert.deepEqual(Object.keys(result).sort(), ["contactList", "openQuestions", "routing"]);
  }
  // The father is Class II under the Schedule: listed only once no Class I relative can be reached.
  const father = familyFixtures.find(family => family.id === "father-is-class-ii")!;
  assert.deepEqual(tokens(succession(father.people, "M", father.answers)), ["H1"]);
  const predeceasedDaughter = familyFixtures.find(family => family.id === "predeceased-daughter-branch")!;
  const branch = succession(predeceasedDaughter.people, "M", predeceasedDaughter.answers).contactList.find(row => row.token === "H3")!;
  assert.deepEqual(branch.basis, ["CLASS_I_PREDECEASED_BRANCH"]);
});

test("T41 routing and open questions: personal law, s.15, minors, partition, coparcenary dates", () => {
  const muslim = familyFixtures.find(family => family.id === "muslim-family")!;
  const m = succession(muslim.people, "M", muslim.answers);
  assert(m.routing.includes("MUSLIM_LAW_REVIEW"));
  assert(m.openQuestions.includes("MUSLIM_FARMLAND_RULE"));
  const noIssue = familyFixtures.find(family => family.id === "female-deceased-no-issue")!;
  assert(succession(noIssue.people, "F", noIssue.answers).routing.includes("S15_SOURCE_OF_PROPERTY_REVIEW"));
  const minor = familyFixtures.find(family => family.id === "minor-applicant-guardian")!;
  assert(succession(minor.people, "M", minor.answers).routing.includes("MINOR_GUARDIAN_REVIEW"));
  const unknown = familyFixtures.find(family => family.id === "unknown-religion-unknown-sex")!;
  const u = succession(unknown.people, "UNKNOWN", unknown.answers);
  assert(u.routing.includes("PERSONAL_LAW_UNCONFIRMED"));
  assert(u.openQuestions.includes("RELIGION_OR_PERSONAL_LAW") && u.openQuestions.includes("SEX_OF_DECEASED"));
  const people = [person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F")];
  const old = succession(people, "M", { religion: "HINDU", acquisition: "ANCESTRAL", deathDate: "2001-03-04", priorPartition: "ORAL", will: "YES" });
  assert.deepEqual(old.routing, ["COPARCENARY_REVIEW", "ORAL_PARTITION_REVIEW", "WILL_REVIEW"]);
  assert(old.openQuestions.includes("DAUGHTER_ALIVE_ON_2005_09_09:p-h2"));
  assert(old.openQuestions.includes("DAUGHTER_MARRIED_BEFORE_1994_07_30:p-h2"));
  const recent = succession(people, "M", { religion: "HINDU", acquisition: "SELF_ACQUIRED", deathDate: "2024-01-01", priorPartition: "NONE", will: "NO", remarriageOrAdoption: "NO" });
  assert.deepEqual(recent.openQuestions, []);
  assert(succession(people, "M", { religion: "HINDU", deathDate: "1950-01-01" }).routing.includes("PRE_1956_LAW_REVIEW"));
});

test("T42 unprimed sibling list raises a possible missing heir and never removes anyone", () => {
  const people = [person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F")];
  people[1]!.siblingList = { labels: ["Ravi", "Lakshmi  "], recordedAt: "2026-12-09T10:00:00.000Z", recordedBy: "operator" };
  const findings = siblingCompare(people, ["Ravi", "Asha"]);
  assert.deepEqual(findings.map(row => row.reason).sort(), ["HEIR_LISTS_MORE_SIBLINGS", "HEIR_LISTS_UNKNOWN_NAME"]);
  assert(findings.every(row => row.kind === "POSSIBLE_MISSING_HEIR"));
  assert.deepEqual(siblingCompare(people, ["Ravi", "Asha"], 5).at(-1), { kind: "POSSIBLE_MISSING_HEIR", reason: "DOCUMENT_COUNT_HIGHER", persons: [], detail: 3 });
  people[1]!.siblingList = { labels: ["ravi"], recordedAt: "2026-12-09T10:00:00.000Z", recordedBy: "operator" };
  assert.deepEqual(siblingCompare(people, ["Ravi", "Asha"]), []);
});

test("T52 a reported death stays unverified until certificate and own number, spouse and children are tried", () => {
  const people = [person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F", { alive: "REPORTED_DECEASED" }), person("H3", "CHILD", "M")];
  const partial = deathClaim(people[1]!, people, { certificateVerified: true, triedOwnNumber: true, triedSpouse: false, triedChildren: true });
  assert.equal(partial.state, "REPORTED_DECEASED");
  assert.deepEqual(partial.missing, ["SPOUSE"]);
  assert.deepEqual(partial.alertPersons, ["p-h1", "p-h3"]);
  assert.equal(deathClaim(people[1]!, people, { certificateVerified: true, triedOwnNumber: true, triedSpouse: true, triedChildren: true }).state, "DEATH_VERIFIED");
  // While unverified, the person stays on the contact list.
  assert(tokens(succession(people, "M", { religion: "HINDU" })).includes("H2"));
});

test("T43/V5 an against-interest answer needs a second, separate private contact on an earlier day", () => {
  const answers = [{ itemCode: "RELINQUISH_WISH", mode: "IN_PERSON" as const, value: "YES" as const }];
  const first = { id: "p-v1", status: "PENDING_PRIVATE_CONFIRMATION" as const, againstInterest: true, answers, channel: "IN_PERSON" as const,
    createdAt: "2026-12-09T05:00:00.000Z", contactRef: "visit-1" };
  const draft = (contactRef: string, now: string) => ({ answers, channel: "IN_PERSON" as const, identityTier: "NONE" as const, contactRef, now, history: [first] });
  assert.equal(judge({ ...draft("visit-1", "2026-12-09T05:00:00.000Z"), history: [] }).status, "PENDING_PRIVATE_CONFIRMATION");
  assert.equal(judge(draft("visit-1", "2026-12-11T05:00:00.000Z")).status, "PENDING_PRIVATE_CONFIRMATION", "same contact");
  assert.equal(judge(draft("visit-2", "2026-12-09T09:00:00.000Z")).status, "PENDING_PRIVATE_CONFIRMATION", "same day, double submission");
  const later = judge(draft("visit-2", "2026-12-23T05:00:00.000Z"));
  assert.equal(judge(draft("visit-2", "2026-12-22T05:00:00.000Z")).status, "PENDING_PRIVATE_CONFIRMATION", "inside the 14 day wait");
  assert.equal(later.status, "RECORDED");
  assert.equal(later.noLegalEffectNote, true, "V6: a relinquishment wish never has legal effect");
});

test("T46/V3 readiness: COMPLETE only when every listed heir heard and confirmed and nothing is open", () => {
  const heard = (id: string, sex: "F" | "M") => ({ id, displayToken: id, sexReported: sex, contactStatus: "HEARD_CONFIRMED", heardAt: "2026-12-09T05:00:00.000Z",
    minor: false, guardianConflict: false, identityTier: "TIER_B_IN_PERSON" } as unknown as Person);
  const people = [heard("H1", "M"), heard("H2", "F"), heard("H3", "F")];
  const rules = { contactList: people.map(row => ({ personId: row.id })), openQuestions: [], routing: [] };
  const base = { people, rules, flags: [], freezes: [], confirmedAt: { H1: "2026-12-09T05:00:00.000Z", H2: "2026-12-09T06:00:00.000Z", H3: "2026-12-10T06:00:00.000Z" } };
  assert.deepEqual(readiness(base), { state: "COMPLETE", reasons: [] });
  const legacyWithoutIdentity = { ...people[0]!, identityTier: undefined } as unknown as Person;
  assert.deepEqual(readiness({ ...base, people: [legacyWithoutIdentity, people[1]!, people[2]!] }).reasons, ["IDENTITY_NOT_PROVEN:H1"]);
  assert.deepEqual(readiness({ ...base, rules: undefined }).reasons, ["RULES_NOT_RUN"]);
  assert.deepEqual(readiness({ ...base, rules: { ...rules, contactList: [] } }), { state: "INCOMPLETE", reasons: ["NO_CONTACTS_LISTED"] });
  const unheard = { ...people[2]!, contactStatus: "NOT_REACHED_NOT_INFORMED", heardAt: undefined } as unknown as Person;
  assert.deepEqual(readiness({ ...base, people: [people[0]!, people[1]!, unheard] }).reasons, ["HEIR_NOT_REACHED_NOT_INFORMED:H3"], "T76 not reached stays INCOMPLETE");
  const open = readiness({ ...base, rules: { ...rules, openQuestions: ["ACQUISITION_TYPE"], routing: ["WILL_REVIEW"] },
    freezes: [{ id: "f", caseId: "c", by: "DLSA", at: "x", reasonCode: "R", leafIndex: 0 }] });
  assert.deepEqual(open.reasons, ["OPEN_QUESTION:ACQUISITION_TYPE", "ROUTING_REVIEW:WILL_REVIEW", "FROZEN"]);
  // T49: two women confirming on the same IST day holds the file until two people close the flag.
  const sameDay = readiness({ ...base, confirmedAt: { ...base.confirmedAt, H3: "2026-12-09T18:00:00.000Z" } });
  assert.deepEqual(sameDay.reasons, ["SAME_DAY_FEMALE_CONFIRMATIONS"]);
  const sameDayTimes = { ...base.confirmedAt, H3: "2026-12-09T18:00:00.000Z" };
  const key = sameDayPatterns(people, sameDayTimes)[0]!.key;
  const closedFlag = { id: "f", kind: "SAME_DAY_FEMALE_CONFIRMATIONS" as const, raisedBy: "RULES" as const, persons: ["H2", "H3"], evidence: [], createdAt: "2026-12-10T00:00:00Z", closedBy: ["a", "b"] as [string, string], sameDayKey: key };
  const closed = readiness({ ...base, confirmedAt: sameDayTimes, flags: [closedFlag] });
  assert.equal(closed.state, "COMPLETE");
  assert.ok(readiness({ ...base, confirmedAt: { ...sameDayTimes, H3: "2026-12-09T18:15:00.000Z" }, flags: [closedFlag] }).reasons.includes("SAME_DAY_FEMALE_CONFIRMATIONS"), "a later confirmation must be reviewed again");
  assert.ok(readiness({ ...base, confirmedAt: sameDayTimes, flags: [{ ...closedFlag, sameDayKey: undefined }] }).reasons.includes("SAME_DAY_FEMALE_CONFIRMATIONS"), "legacy unscoped closures cannot approve an unknown pattern");
});

test("readiness uses confirmed clean statements rather than later disputes or unconfirmed visits", async () => {
  const store = new MemoryStore();
  const base = "orgs/o/cases/c";
  await store.transaction(async tx => {
    for (const id of ["a", "b"]) tx.put(`${base}/persons/${id}`, { id, displayToken: id, sexReported: "F", contactStatus: "HEARD_CONFIRMED", identityTier: "TIER_B_IN_PERSON" });
    tx.put(`${base}/heirs/rules`, { contactList: [{ personId: "a" }, { personId: "b" }], openQuestions: [], routing: [] });
    const statement = (id: string, personId: string, version: number, createdAt: string, value: string, channel = "CALL") => ({ id, personId, version, createdAt, channel, status: "RECORDED", answers: [{ value }] });
    tx.put(`${base}/statements/a-1`, statement("a-1", "a", 1, "2026-12-09T05:00:00Z", "NONE"));
    tx.put(`${base}/statements/b-1`, statement("b-1", "b", 1, "2026-12-09T06:00:00Z", "NONE"));
    tx.put(`${base}/statements/a-2`, statement("a-2", "a", 2, "2026-12-10T05:00:00Z", "DISPUTE"));
    tx.put(`${base}/statements/b-2`, statement("b-2", "b", 2, "2026-12-10T06:00:00Z", "NONE", "IN_PERSON"));
    tx.put(`${base}/visitChecks/b-2`, { id: "b-2" });
  });
  const files = new Files(null as never, null as never, null as never, null as never, null as never);
  const state = await files.state(store, "o", "c");
  assert.deepEqual(state.confirmedAt, { a: "2026-12-09T05:00:00Z", b: "2026-12-09T06:00:00Z" });
  assert.ok(state.result.reasons.includes("SAME_DAY_FEMALE_CONFIRMATIONS"));
});

test("T46/T62 script lint blocks banned intents, needs the DPDP notice first, opt-out and SMS length", () => {
  const good: LintInput = { channel: "SMS", intendedUse: "HEADSUP", text: "DPDP notice: LIRA, a free service, has a land record notice for {village}. Call {number}. Reply STOP to stop." };
  assert.deepEqual(scriptLint(good), { ok: true, violations: [] });
  const codes = (text: string, extra: Partial<typeof good> = {}) => scriptLint({ ...good, ...extra, text }).violations.map(row => row.code);
  assert.deepEqual(codes("DPDP notice. Do you agree to the transfer? STOP to stop."), ["ASKS_CONSENT_TO_TRANSFER"]);
  assert.deepEqual(codes("DPDP notice. Will you claim your share? STOP to stop."), ["ASKS_SHARE_CLAIM"]);
  assert.deepEqual(codes("DPDP notice. Send the OTP now. STOP to stop."), ["ASKS_MONEY_OR_OTP"]);
  assert.deepEqual(codes("DPDP notice. LIRA never asks for money, OTP or your share. STOP to stop."), [], "saying LIRA never asks is allowed");
  assert.deepEqual(codes("Is anyone missing? DPDP notice. STOP to stop.", { intendedUse: "FIRST_CONTACT", channel: "IVR" }), ["MISSING_DPDP_NOTICE"], "notice must come before a question");
  assert.deepEqual(codes("DPDP notice. Reply soon."), ["MISSING_OPT_OUT"]);
  assert.deepEqual(codes("DPDP notice. Message for {relative}. STOP to stop."), ["NAMES_RELATIVE"]);
  assert.deepEqual(codes("DPDP notice. Respond within 15 days or lose out. STOP to stop."), ["COMPUTES_DEADLINE"]);
  assert.deepEqual(codes("DPDP notice. " + "ನೋಟಿಸ್ ".repeat(30) + "STOP to stop."), ["TOO_LONG"]);
  assert.deepEqual(codes("The notice date is {officialDate}.", { intendedUse: "RECEIPT" }), [], "an alert quotes the printed date through a placeholder");
});

test("T81/V16 AI redaction drops contact fields, blanks long digit runs and refuses protected people", () => {
  const out = redactForAi({ persons: [{ token: "H1", name: "Real Name", phone: "9845000001", note: "call 98450 00001 or Aadhaar 1234 5678 9012", protected: false }] });
  assert.deepEqual(out, { persons: [{ token: "H1", note: "call [REDACTED] or Aadhaar [REDACTED]", protected: false }] });
  assert.throws(() => redactForAi({ persons: [{ token: "H2", protected: true }] }), /PROTECTED_PERSON_IN_AI_INPUT/);
});

const emulatorEnv = { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" };

function deskApproval(extra: Record<string, unknown> = {}) {
  const contact = (name: string) => ({ name, walkIn: name + " walk-in", hours: "10-5" });
  const help = { synthetic: false, locality: "ka-demo", version: "h1", checkedOn: "2026-12-01", validUntil: "2027-12-01",
    primary: { en: contact("Primary"), kn: contact("ಪ್ರಾಥಮಿಕ") }, alternate: { en: contact("Alternate"), kn: contact("ಪರ್ಯಾಯ") } };
  const file = join(mkdtempSync(join(tmpdir(), "lira-desk-")), "desk.json");
  writeFileSync(file, JSON.stringify({ projectId: "approved-desk", orgId: "org-a", packDiscriminator: "ka-demo", reference: "ref-1", reviewedBy: "reviewer-1", validUntil: "2099-01-01",
    retainWorkingDays: 30, retainAuditDays: 365, localCustodyApproved: true, documentEgressBlocked: true, publicHelp: help, ...extra }));
  return file;
}
const infraEnv = { LIRA_KMS_LOG_SIGNING_KEY: "projects/approved-desk/locations/asia-south1/keyRings/lira/cryptoKeys/log-signing/cryptoKeyVersions/1",
  LIRA_KMS_CONTACT_DEK_KEY: "projects/approved-desk/locations/asia-south1/keyRings/lira/cryptoKeys/contact-dek",
  LIRA_TASKS_QUEUE: "projects/approved-desk/locations/asia-south1/queues/lira-outreach", LIRA_SERVICE_URL: "https://lira-api-abc.a.run.app",
  LIRA_SECRET_LOOKUP_PEPPER: "pepper-from-secret-manager", LIRA_CONTACT_DEK_WRAPPED: "d3JhcHBlZA==" };
const deskEnv = (extra: Record<string, string> = {}, approval: Record<string, unknown> = {}, mode = "AUTHORIZED_DESK") => ({
  LIRA_MODE: mode, FIREBASE_PROJECT_ID: "approved-desk", LIRA_APPROVED_PROJECT_ID: "approved-desk", LIRA_CURSOR_SECRET: "unit-only-32-byte-cursor-key-123",
  LIRA_APPROVED_DESK_CONFIG: deskApproval(approval), ...infraEnv, ...extra });
const cpaas = { dltEntityId: "dlt-1", cpaasContractRef: "contract-1", processorAgreements: { cpaas: "dpa-cpaas-1" }, dpdpNoticeVersion: "notice-v1", grievanceNumber: "080-0000000" };
const exotel = { LIRA_TELEPHONY_PROVIDER: "EXOTEL", LIRA_EXOTEL_ACCOUNT_SID: "sid-12345678", LIRA_EXOTEL_API_KEY: "key-12345678", LIRA_EXOTEL_API_TOKEN: "token-12345678",
  LIRA_EXOTEL_CALLER_ID: "08000000000", LIRA_EXOTEL_FLOW_ID_FIRST_CONTACT: "flow-12345678", LIRA_WEBHOOK_PATH_TOKEN: "w".repeat(40) };

test("T81/M10 live providers start only when their gate passes; CI and the emulator refuse them", () => {
  assert.deepEqual(loadConfig(emulatorEnv).providers, { telephony: "FAKE", voice: "FAKE", payments: "FAKE" });
  for (const bad of [{ LIRA_TELEPHONY_PROVIDER: "EXOTEL" }, { LIRA_PAYMENTS_PROVIDER: "RAZORPAY" }, { LIRA_VOICE_PROVIDER: "SARVAM" }]) {
    assert.throws(() => loadConfig({ ...emulatorEnv, ...bad }), /Live provider gate not met/);
  }
  assert.throws(() => loadConfig({ ...emulatorEnv, LIRA_TELEPHONY_PROVIDER: "TWILIO" }), /Invalid provider/);
  assert.throws(() => loadConfig({ ...emulatorEnv, LIRA_PAYMENTS_PROVIDER: "RAZORPAY", CI: "true" }), /blocked in CI/);
  // Real-data modes need an approval file and Mumbai-region infrastructure.
  assert.throws(() => loadConfig({ ...emulatorEnv, LIRA_MODE: "FIELD_DISCOVERY" }), /requires/);
  const base = deskEnv();
  assert.equal(loadConfig(base).infra?.tasksQueue, infraEnv.LIRA_TASKS_QUEUE);
  assert.equal(loadConfig(deskEnv({}, {}, "FIELD_DISCOVERY")).mode, "FIELD_DISCOVERY");
  assert.throws(() => loadConfig({ ...base, LIRA_TASKS_QUEUE: infraEnv.LIRA_TASKS_QUEUE.replace("asia-south1", "us-central1") }), /asia-south1/);
  assert.throws(() => loadConfig({ ...base, LIRA_KMS_LOG_SIGNING_KEY: "" }), /asia-south1/);
  assert.throws(() => loadConfig({ ...base, LIRA_SERVICE_URL: "http://lira.example" }), /https/);
  assert.throws(() => loadConfig({ ...base, LIRA_CONTACT_DEK_WRAPPED: "" }), /vault pepper/);
  // Telephony: all paperwork and secrets, in the right mode.
  const live = loadConfig(deskEnv(exotel, cpaas));
  assert.equal(live.providers.telephony, "EXOTEL");
  assert.throws(() => loadConfig(deskEnv(exotel, { ...cpaas, cpaasContractRef: undefined })), /telephony needs/);
  assert.throws(() => loadConfig(deskEnv(exotel, { ...cpaas, processorAgreements: {} })), /telephony needs/);
  assert.throws(() => loadConfig(deskEnv({ ...exotel, LIRA_EXOTEL_API_TOKEN: "" }, cpaas)), /telephony secrets/);
  assert.throws(() => loadConfig(deskEnv(exotel, cpaas, "FIELD_DISCOVERY")), /FIELD_DISCOVERY with fdTelephonyApproved/);
  assert.equal(loadConfig(deskEnv(exotel, { ...cpaas, fdTelephonyApproved: true }, "FIELD_DISCOVERY")).providers.telephony, "EXOTEL");
  // Payments need the agreement and the neutral payer (B01).
  const pay = { LIRA_PAYMENTS_PROVIDER: "RAZORPAY", LIRA_RAZORPAY_KEY_ID: "rzp_test_1234", LIRA_RAZORPAY_KEY_SECRET: "secret-12345678", LIRA_RAZORPAY_WEBHOOK_SECRET: "whsec-1234567890abcdef" };
  assert.equal(loadConfig(deskEnv(pay, { processorAgreements: { payments: "dpa-pay-1" }, neutralPayerRef: "payer-1" })).providers.payments, "RAZORPAY");
  assert.throws(() => loadConfig(deskEnv(pay, { processorAgreements: { payments: "dpa-pay-1" } })), /neutralPayerRef/);
  // AI approval now reads the spec's field names.
  const ai = { LIRA_AI_REAL_DATA_APPROVED: "true" };
  assert.equal(loadConfig(deskEnv(ai, { processorAgreements: { ai: "dpa-ai-1" }, aiDataResidencyConfirmed: true, aiModelName: "model-1" })).ai.realDataApproved, true);
  assert.throws(() => loadConfig(deskEnv(ai, { processorAgreements: { ai: "dpa-ai-1" }, aiModelName: "model-1" })), /AI approval/);
  assert.throws(() => loadConfig({ ...emulatorEnv, LIRA_WITNESS_ENDPOINTS_JSON: "[]" , LIRA_MODE: "HOSTED_FIXTURE" }));
});

test("M10 stand-in keys, signer and queue are refused in real-data modes", () => {
  const config = loadConfig(deskEnv());
  const fakes = { keys: new LocalContactKeys("x".repeat(32)), signer: new LocalLogSigner(), tasks: new MemoryTaskQueue() };
  assert.throws(() => assertProductionAdapters(config, fakes), /stand-in keys, signer, tasks/);
  assert.doesNotThrow(() => assertProductionAdapters(loadConfig(emulatorEnv), fakes));
  const real = { keys: { ...fakes.keys, kind: "KMS" as const } as never, signer: { kind: "KMS" } as never, tasks: { kind: "CLOUD_TASKS" } as never };
  assert.doesNotThrow(() => assertProductionAdapters(config, real));
});

test("M10 Cloud KMS and Cloud Tasks adapters call the client with the right shapes", async () => {
  // KMS signs a digest; the fake signs the message it is told to expect and checks the digest matches it.
  const pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
  let expected = "";
  const wrapKey = randomBytes(32);
  const kms: KmsClient = {
    async getPublicKey() { return [{ pem: pair.publicKey.export({ type: "spki", format: "pem" }).toString() }]; },
    async asymmetricSign(request) {
      assert.deepEqual(request.digest.sha256, createHash("sha256").update(expected).digest());
      return [{ signature: createSign("sha256").update(expected).sign(pair.privateKey) }];
    },
    async encrypt(request) { return [{ ciphertext: Buffer.from(request.plaintext.map((byte, index) => byte ^ wrapKey[index]!)) }]; },
    async decrypt(request) { return [{ plaintext: Buffer.from(request.ciphertext.map((byte, index) => byte ^ wrapKey[index]!)) }]; },
  };
  const name = "projects/p/locations/asia-south1/keyRings/r/cryptoKeys/log-signing/cryptoKeyVersions/3";
  const signer = await KmsLogSigner.create(kms, name);
  assert.deepEqual([signer.kind, signer.keyVersion], ["KMS", "kms-3"]);
  expected = "head message";
  const signature = await signer.sign(expected);
  assert(createVerify("sha256").update(expected).verify(signer.publicKeyPem(), Buffer.from(signature, "base64")));
  // Envelope keys: wrap once, unwrap at start, then seal and open locally.
  const wrapped = await wrapNewDek(kms, "projects/p/locations/asia-south1/keyRings/r/cryptoKeys/contact-dek");
  const keys = await kmsContactKeys(kms, "k", wrapped, "pepper-from-secret-manager");
  assert.equal(keys.kind, "KMS");
  assert.equal(await keys.open(await keys.seal("9845000001")), "9845000001");
  assert.notEqual(await keys.lookup("9845000001"), await new LocalContactKeys("x".repeat(32)).lookup("9845000001"));
  await assert.rejects(keys.open("v1.AAAA"), /CONTACT_VAULT_INTEGRITY/);
  // Cloud Tasks: an HTTPS task to the internal route, carrying the secret header and the due time.
  const created: unknown[] = [];
  const queue = new CloudTasksQueue({ async createTask(request) { created.push(request); return {}; } }, "projects/p/locations/asia-south1/queues/q", "https://lira.example/", "t".repeat(40));
  await queue.enqueue({ kind: "LADDER", org: "org-a", caseId: "c1", personId: "p1", at: "2026-12-10T05:00:00.000Z" });
  const task = (created[0] as { parent: string; task: { httpRequest: { url: string; headers: Record<string, string>; body: string }; scheduleTime: { seconds: number } } });
  assert.equal(task.parent, "projects/p/locations/asia-south1/queues/q");
  assert.equal(task.task.httpRequest.url, "https://lira.example/v1/internal/tasks");
  assert.equal(task.task.httpRequest.headers["x-lira-webhook-token"], "t".repeat(40));
  assert.equal(task.task.scheduleTime.seconds, Date.parse("2026-12-10T05:00:00.000Z") / 1000);
  assert.deepEqual(JSON.parse(Buffer.from(task.task.httpRequest.body, "base64").toString()), { kind: "LADDER", org: "org-a", caseId: "c1", personId: "p1", at: "2026-12-10T05:00:00.000Z" });
  assert.throws(() => new CloudTasksQueue({ createTask: async () => ({}) }, "q", "http://insecure.example", "t".repeat(40)), /https/);
});

/** A valid Aadhaar-shaped number: the first eleven digits plus the Verhoeff check digit. */
const aadhaar = (first11: string) => first11 + [..."0123456789"].find(check => verhoeff(first11 + check))!;

test("T61/V11 Aadhaar numbers are masked to the last four; look-alikes and other numbers are kept; boxes are opaque", async () => {
  const real = aadhaar("23456789012");
  assert(verhoeff(real) && !verhoeff(real.slice(0, 11) + String((Number(real[11]) + 1) % 10)));
  assert.equal(maskAadhaar("UID " + real + " end"), "UID XXXXXXXX" + real.slice(8) + " end");
  const spaced = real.slice(0, 4) + " " + real.slice(4, 8) + " " + real.slice(8);
  assert.equal(maskAadhaar(spaced), "XXXXXXXX" + real.slice(8));
  assert.equal(maskAadhaar(real.slice(0, 4) + "-" + real.slice(4, 8) + "-" + real.slice(8)), "XXXXXXXX" + real.slice(8));
  const wrongCheck = real.slice(0, 11) + String((Number(real[11]) + 1) % 10);
  assert.equal(maskAadhaar(wrongCheck), wrongCheck, "fails the checksum, so it is not an Aadhaar number");
  assert.equal(maskAadhaar("1" + real.slice(1)), "1" + real.slice(1), "Aadhaar never starts with 0 or 1");
  assert.equal(maskAadhaar("9" + real), "9" + real, "part of a longer digit run");
  assert.equal(maskAadhaar("Survey 123/4A, phone 9845012345"), "Survey 123/4A, phone 9845012345");
  assert(hasAadhaar("x " + real) && !hasAadhaar("no id here"));
  // Opaque boxes over matched word boxes: pixels inside go black, pixels outside stay white.
  const white = await sharp({ create: { width: 100, height: 60, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const out = await blackOut(white, [{ left: 10, top: 10, width: 30, height: 20 }, { left: 90, top: 50, width: 40, height: 40 }]);
  const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
  const pixel = (x: number, y: number) => data[(y * info.width + x) * info.channels]!;
  assert.deepEqual([pixel(20, 20), pixel(95, 55), pixel(50, 40), pixel(5, 5)], [0, 0, 255, 255]);
});
