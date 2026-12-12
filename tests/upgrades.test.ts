import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApp } from "../apps/api/app.js";
import { loadConfig, type Config } from "../apps/api/config.js";
import { guardText } from "../apps/api/adapters/ocr.js";
import { StoreTaskQueue } from "../apps/api/adapters/tasks.js";
import { FakeTelephony } from "../apps/api/adapters/telephony/fake.js";
import { orgPath } from "../apps/api/core.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { LiRAError } from "../packages/contracts/errors.js";
import { inventedFigures, upgradeAgentKeys } from "../packages/contracts/upgradeAgents.js";
import { diffDocument } from "../packages/domain/v2/documents.js";
import { legalGates } from "../packages/domain/v2/gates.js";
import { buyout, priceReadiness, reconcile, toAcres, type PriceInput } from "../packages/domain/v2/land.js";
import { neutralShare, upiLink } from "../packages/domain/v2/money.js";
import { certificate, sealOf } from "../packages/domain/v2/seal.js";
import { fixturePack } from "../packs/karnataka.js";

// ---------- Engines ----------
const extent = (acres: number, guntas = 0, annas = 0) => ({ acres, guntas, annas });
const parcel = (over: Partial<PriceInput>): PriceInput => ({ rtcGross: extent(2, 20), akarbandGross: extent(2, 20), kharabAGuntas: 0, kharabBGuntas: 0, hissaDemarcated: true,
  landClass: "WET", guidancePerAcreInr: 1_800_000, localCompRatio: 1.35, nComps: 4, irrigation: "CANAL_PERENNIAL", roadAccess: "VILLAGE_TAR", heirsStatus: "ALL_CONFIRMED",
  ptclFlag: false, existingEncumbranceInr: 0, col12CultivatorMismatch: false, ...over });
const near = (actual: number | null, expected: number, name: string) => assert.ok(actual !== null && Math.abs(actual - expected) <= 2_000, name + ": " + actual + " is not about " + expected);

test("A.GG.AA is read as guntas, never as a decimal", () => {
  assert.equal(toAcres(extent(1, 21)), 1.525);
  const r = reconcile({ rtcGross: extent(4), akarbandGross: extent(3, 20), kharabAGuntas: 4, kharabBGuntas: 12, hissaDemarcated: false, multiOwner: true, registry: "BHOOMI_RTC" });
  assert.deepEqual([r.legalGrossAcres, r.effectiveProductiveAcres, r.requiresDurasti, r.requiresPhodiOr11E, r.recommendedSurveyRoute], [3.5, 3.125, true, true, "AC_SEC_136_3_DURASTI"]);
  assert.equal(reconcile({ rtcGross: extent(0, 12), akarbandGross: extent(0, 12), kharabAGuntas: 0, kharabBGuntas: 0, hissaDemarcated: true, multiOwner: false, registry: "ESWATHU_GP", eswathuForm: "FORM_11B" }).smallPlotSiteRuleTriggered, true);
});

// The five reference parcels. The specification gives the results; the guidance rates and sale ratios below were chosen to reproduce them.
test("benchmark 1, Mandya clean canal land", () => {
  const r = priceReadiness(parcel({}));
  assert.equal(r.guidanceFloorInr, 4_500_000);
  near(r.distressLowInr, 4_508_000, "low"); near(r.realizableMidInr, 5_474_000, "mid"); near(r.adjustedHighInr, 6_439_000, "high"); near(r.safeLoanCeilingInr, 3_010_000, "loan");
  assert.deepEqual([r.confidenceScore, r.confidenceBand, r.lenderVerdict.startsWith("COLLATERAL-READY")], [90, "HIGH", true]);
});
test("benchmark 2, Tumakuru with an unreached sister", () => {
  const r = priceReadiness(parcel({ rtcGross: extent(3, 10), akarbandGross: extent(3, 10), kharabAGuntas: 5, hissaDemarcated: false, guidancePerAcreInr: 800_000, irrigation: "BOREWELL",
    localCompRatio: 1.025, nComps: 2, heirsStatus: "UNREACHED", existingEncumbranceInr: 150_000 }));
  assert.equal(r.effectiveAcres, 3.156);
  assert.equal(r.totalHaircutPct, 55);
  near(r.distressLowInr, 862_000, "low"); near(r.realizableMidInr, 1_046_000, "mid"); near(r.adjustedHighInr, 1_231_000, "high"); near(r.netRealizableEquityInr, 896_000, "equity");
  assert.deepEqual([r.safeLoanCeilingInr, r.confidenceScore, r.confidenceBand], [0, 46, "LOW"]);
});
test("benchmark 3, Kalaburagi Akarband mismatch with Kharab B", () => {
  const r = priceReadiness(parcel({ rtcGross: extent(4), akarbandGross: extent(3, 20), kharabAGuntas: 4, kharabBGuntas: 12, guidancePerAcreInr: 540_000, irrigation: "RAINFED", localCompRatio: null, nComps: 0 }));
  assert.equal(r.effectiveAcres, 3.125); assert.equal(r.totalHaircutPct, 15);
  near(r.distressLowInr, 954_000, "low"); near(r.realizableMidInr, 1_158_000, "mid"); near(r.adjustedHighInr, 1_363_000, "high"); near(r.safeLoanCeilingInr, 521_000, "loan");
  assert.deepEqual([r.confidenceScore, r.lenderVerdict.startsWith("CONDITIONAL")], [42, true]);
});
test("benchmark 4, Kolar granted land", () => {
  const r = priceReadiness(parcel({ rtcGross: extent(1, 30), akarbandGross: extent(1, 30), guidancePerAcreInr: 1_600_000, localCompRatio: 0.9518, ptclFlag: true }));
  assert.equal(r.totalHaircutPct, 40);
  near(r.distressLowInr, 1_187_000, "low"); near(r.realizableMidInr, 1_441_000, "mid"); near(r.adjustedHighInr, 1_695_000, "high"); near(r.safeLoanCeilingInr, 576_000, "loan");
  assert.deepEqual([r.confidenceScore, r.lenderVerdict.startsWith("RESTRICTED")], [80, true]);
});
test("benchmark 5, Hassan contested estate: every figure is blocked", () => {
  const r = priceReadiness(parcel({ heirsStatus: "DISPUTED" }));
  assert.deepEqual([r.hardBlock, r.distressLowInr, r.realizableMidInr, r.adjustedHighInr, r.safeLoanCeilingInr], [true, null, null, null, 0]);
  assert.equal(buyout(r, 3), null);
});
test("buyout bands and fixed family duties", () => {
  const deal = buyout(priceReadiness(parcel({})), 3)!;
  assert.deepEqual([deal.partitionDeed.stampDutyInr, deal.partitionDeed.registrationInr, deal.familyReleaseDeed.stampDutyInr], [3000, 600, 1000]);
});

test("legal gates: oral partition, Muslim farm land, will cap, probate, minors and forgery", () => {
  const base = { hasMinorHeir: false, anyHeirNotReached: false, anyHeirProtected: false, forgerySuspected: false, notarisedRelinquishment: false, willShareOverOneThird: false, agricultural: true };
  assert.ok(legalGates({ ...base, religion: "HINDU", priorPartition: "ORAL" }).warnings.includes("INVALID_ORAL_PARTITION_WARNING"));
  const muslim = legalGates({ ...base, religion: "MUSLIM", willShareOverOneThird: true });
  assert.deepEqual(muslim.warnings, ["ADVOCATE_REQUIRED_MUSLIM_AGRI_CARVEOUT", "MUSLIM_WILL_ONE_THIRD_CAP"]);
  assert.ok(legalGates({ ...base, religion: "CHRISTIAN", will: "YES" }).warnings.includes("PROBATE_LIKELY_REQUIRED_FLAG"));
  assert.ok(legalGates({ ...base, notarisedRelinquishment: true }).warnings.includes("BLOCKER_REGISTERED_RELEASE_REQUIRED"));
  assert.deepEqual(legalGates({ ...base, hasMinorHeir: true }).mediationBlockReasons, ["MINOR_INVOLVED"]);
  assert.equal(legalGates({ ...base, forgerySuspected: true }).mediationEligible, false);
});

test("records, masking, money and seals", () => {
  assert.equal(diffDocument({ membersOnDocument: 5 }, 3)[0]!.code, "MEMBER_NOT_DECLARED");
  assert.doesNotMatch(guardText("id 1234 5678 9012 and 999999999999"), /\d{4}[\s-]?\d{4}[\s-]?\d{4}/);
  assert.equal(neutralShare(99), 9.9);
  assert.match(upiLink("desk@upi", "LiRA", "tx1", 99), /^upi:\/\/pay\?pa=desk@upi&.*am=99&cu=INR$/);
  const hash = sealOf({ a: 1, b: 2 }, "");
  assert.equal(hash, sealOf({ b: 2, a: 1 }, ""));
  assert.notEqual(hash, sealOf({ a: 1, b: 3 }, ""));
  assert.equal(certificate(hash, "now", "desk").partA.signature, "", "nobody's signature is filled in for them");
  assert.equal(inventedFigures("about Rs 45,000", { low: 45000 }), false);
  assert.equal(inventedFigures("about Rs 99,000", { low: 45000 }), true);
  assert.equal(inventedFigures("worth Rs 5", { hardBlock: true }), true);
});

// ---------- Over HTTP ----------
const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const seats = { operator: "OPERATOR", central: "CENTRAL_REVIEWER", safety: "SAFETY_LEAD", reviewer: "REVIEWER" } as const;
type Seat = keyof typeof seats;
const tokenOf = (uid: string) => "synthetic-" + uid + "-token-aaaaaaaaaaaaaaaaaaaa";
const root = "/v1/orgs/org-a";

const land = { district: "Mandya", taluk: "Mandya", hobli: "Kasaba", village: "Demo", surveyNumber: "42", hissaNumber: "2A" };
async function desk(override: Config = config) {
  const store = new MemoryStore(), telephony = new FakeTelephony(override.webhookToken), tasks = new StoreTaskQueue(store);
  const time = { now: "2026-12-09T06:00:00.000Z" };
  await store.transaction(async tx => {
    for (const [uid, role] of Object.entries(seats)) tx.put(orgPath("org-a") + "/members/" + uid, { uid, role, active: true });
    tx.put(orgPath("org-a") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("org-a") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
  });
  let n = 0, key = 0;
  const app = await buildApp({ store, rate: 5000, config: override, telephony, tasks, clock: () => time.now, ids: () => "id" + String(++n).padStart(6, "0"),
    auth: { async verify(value) { const uid = Object.keys(seats).find(seat => tokenOf(seat) === value); if (!uid) throw new LiRAError(401, "UNAUTHENTICATED"); return uid; } } });
  const made = await app.inject({ method: "POST", url: root + "/cases", headers: { authorization: "Bearer " + tokenOf("operator"), "idempotency-key": "upgrade-case-0001" },
    payload: { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "test-v1", ...(override.mode === "EMULATOR" ? {} : { parcel: land }) } });
  const path = root + "/cases/" + made.json().id;
  // Staff see only assigned files: the reviewer joins this one.
  await store.transaction(async tx => {
    const key_ = orgPath("org-a") + "/cases/" + made.json().id;
    tx.put(key_, { ...await tx.get<{ assigned: string[] }>(key_), assigned: ["operator", "reviewer"] });
  });
  const read = async (suffix: string, seat: Seat = "operator") => (await app.inject({ url: path + suffix, headers: { authorization: "Bearer " + tokenOf(seat) } })).json();
  const version = async () => (await read("/readiness")).version as number;
  const post = async (suffix: string, payload: object = {}, seat: Seat = "operator") => app.inject({ method: "POST", url: path + suffix, payload, headers: {
    authorization: "Bearer " + tokenOf(seat), "idempotency-key": "upgrade-test-" + String(++key).padStart(4, "0"), "if-match": '"v' + await version() + '"' } });
  const ok = async (response: ReturnType<typeof post>) => { const done = await response; assert.ok(done.statusCode < 300, done.body); return done.json(); };
  const person = (token: string, sex: string, isApplicant = false) => ({ token, kin: "CHILD", sex, alive: "ALIVE", label: "child", minor: false, isApplicant, language: "kn", ownPhone: true, elderly: false });
  await ok(post("/family/intake", { deceasedSex: "M", people: [person("H1", "M", true), person("H2", "F"), person("H3", "F")] }));
  await ok(post("/family/answers", { religion: "HINDU" }));
  const ids = Object.fromEntries((await read("/persons")).items.map((row: { displayToken: string; id: string }) => [row.displayToken, row.id])) as Record<string, string>;
  for (const [i, token] of ["H1", "H2", "H3"].entries()) await ok(post("/persons/" + ids[token] + "/contacts", { kind: "MOBILE", value: "984500000" + (i + 1), source: "HEIR_SELF" }));
  await ok(post("/rules/run"));
  /** A desk keypad call: returns the server's prompts in order. */
  const call = async (personId: string, keys: string[]) => {
    const started = await ok(post("/persons/" + personId + "/simulate-call"));
    const prompts: string[] = [];
    for (const digits of keys) {
      const step = await app.inject({ method: "POST", url: path + "/simulate-step", payload: { attemptToken: started.attemptToken, digits }, headers: { authorization: "Bearer " + tokenOf("operator") } });
      assert.equal(step.statusCode, 200, step.body);
      prompts.push(step.json().prompt);
    }
    return prompts;
  };
  const open = (parcel: object, key_: string) => app.inject({ method: "POST", url: root + "/cases", headers: { authorization: "Bearer " + tokenOf("operator"), "idempotency-key": key_ },
    payload: { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "test-v1", parcel } });
  return { app, store, telephony, tasks, time, ids, read, post, ok, call, open };
}

test("notice before questions, and only a completed read-back marks an heir heard", async () => {
  const d = await desk();
  try {
    assert.deepEqual(await d.call(d.ids.H2!, ["2"]), ["OPENING_SAFETY_DPDP"], "no question is asked without consent");
    assert.deepEqual(await d.call(d.ids.H2!, ["1", "1", "1", "1"]), ["ITEM_ANYONE_MISSING", "ITEM_ANYONE_WRONG", "READBACK_CONFIRM", "CONSENT_RECORD_RETAIN_ALERT"]);
    const people = (await d.read("/persons")).items as { displayToken: string; contactStatus: string }[];
    assert.equal(people.find(row => row.displayToken === "H2")!.contactStatus, "HEARD_CONFIRMED");
  } finally { await d.app.close(); }
});

test("the silent duress key sounds like a normal ending, protects the heir and tells only safety staff", async () => {
  const d = await desk();
  try {
    assert.deepEqual(await d.call(d.ids.H2!, ["1", "*"]), ["ITEM_ANYONE_MISSING", "CLOSE_RECEIPT_AND_LEGAL_AID"]);
    assert.doesNotMatch(JSON.stringify(await d.read("/persons")), /duress|coercion/i);
    assert.equal((await d.read("/safety-alerts", "safety")).items.length, 1);
    assert.equal((await d.read("/safety-alerts", "operator")).error.code, "CAPABILITY_DENIED");
    assert.equal((await d.read("/upgrades")).gates.mediationEligible, false);
  } finally { await d.app.close(); }
});

test("pressing 8 withdraws consent and blocks the number", async () => {
  const d = await desk();
  try {
    assert.deepEqual(await d.call(d.ids.H3!, ["8"]), ["LATER_GOODBYE"]);
    const points = (await d.read("/persons/" + d.ids.H3 + "/contacts")).items as { blocked: boolean; blockReason: string }[];
    assert.ok(points.every(point => point.blocked && point.blockReason === "DNC"));
    assert.equal((await d.store.list(orgPath("org-a") + "/dnc", { limit: 10 })).length, 1);
  } finally { await d.app.close(); }
});

test("scheduled steps live in the database, so a restarted server still has them", async () => {
  const d = await desk();
  try {
    await d.ok(d.post("/outreach/start"));
    const restarted = new StoreTaskQueue(d.store);
    assert.equal((await restarted.pending()).length, 3);
    assert.equal((await restarted.take("2026-12-30T00:00:00.000Z")).length, 3);
    assert.equal((await restarted.take("2026-12-30T00:00:00.000Z")).length, 0, "a job is handed out once");
  } finally { await d.app.close(); }
});

test("land, price, watchlist, dossier seal and public check", async () => {
  const d = await desk();
  try {
    const where = { district: "Mandya", taluk: "Mandya", hobli: "Kasaba", village: "Demo", surveyNumber: "42", hissaNumber: "2A" };
    const watched = await d.app.inject({ method: "POST", url: "/v1/public/watchlist", payload: { org: "org-a", ...where, phone: "9845000009", preferredLanguage: "kn", relationshipClaimed: "DAUGHTER", consent: true } });
    assert.equal(watched.statusCode, 200, watched.body);
    assert.doesNotMatch(JSON.stringify(await d.store.list(orgPath("org-a") + "/watchlist", { limit: 5 })), /9845000009/);
    await d.ok(d.post("/spatial", { rtcGross: extent(2, 20), akarbandGross: extent(2, 20), kharabAGuntas: 0, kharabBGuntas: 0, hissaDemarcated: true, multiOwner: true,
      soilClass: "WET", irrigation: "CANAL_PERENNIAL", roadAccess: "VILLAGE_TAR", ptclGrantFlag: false, col11EncumbranceInr: 0, col12CultivatorMismatch: false, parcel: where }));
    assert.equal(d.telephony.sms.at(-1)!.templateId, "WATCHLIST_KN");
    assert.ok((await d.read("/readiness")).reasons.includes("HOLD:WATCHLIST_HEIR_DETECTED"));
    await d.ok(d.post("/price", { guidancePerAcreInr: 1_800_000, guidanceSource: "typed from the portal", localCompRatio: 1.35, nComps: 4 }));
    assert.equal((await d.read("/upgrades")).result.hardBlock, true, "an open hold blocks the figures");
    const hold = (await d.read("/upgrades")).holds[0];
    assert.equal((await d.post("/holds/" + hold.id + "/release", {}, "operator")).statusCode, 403);
    await d.ok(d.post("/holds/" + hold.id + "/release", {}, "central"));
    assert.equal((await d.read("/upgrades")).result.hardBlock, false);

    const sealed = (await d.ok(d.post("/dossiers/bank-collateral"))).sealed;
    assert.match(sealed.hash, /^[a-f0-9]{64}$/);
    assert.equal(sealed.certificate.partB.hash, sealed.hash);
    const check = await d.app.inject({ url: "/v1/public/verify/" + sealed.hash });
    assert.equal(check.statusCode, 200, check.body);
    assert.doesNotMatch(check.body, /984500000|"H[1-9]"/, "the public check names nobody");
    assert.equal((await d.app.inject({ url: "/v1/public/verify/" + sealOf({ ...sealed.payload, readiness: "COMPLETE!" }, sealed.prevHash) })).statusCode, 404);
  } finally { await d.app.close(); }
});

test("documents keep confirmed values only, and differ from the declared family", async () => {
  const d = await desk();
  try {
    await d.ok(d.post("/documents", { docType: "RATION_CARD", sha256: "a".repeat(64), aadhaarMaskingConfirmed: true, ocrProvider: "TYPED_BY_STAFF", fields: { membersOnDocument: 5 }, note: "id 1234 5678 9012" }));
    const [doc] = (await d.read("/upgrades")).documents;
    assert.equal(doc.discrepancyFlags[0].code, "MEMBER_NOT_DECLARED");
    assert.doesNotMatch(doc.note, /1234 5678/);
  } finally { await d.app.close(); }
});

test("a payment needs two people, the fund takes a tenth, and a fraud report holds the file", async () => {
  const d = await desk();
  try {
    const intent = await d.ok(d.post("/payments/upi-intent", { tier: "TIER_1A_299", stage: "RETAINER" }));
    await d.ok(d.post("/payments/confirm", { txId: intent.id, utr: "UTR123456789" }));
    assert.equal((await d.post("/payments/confirm", { txId: intent.id, utr: "UTR123456789" })).json().error.code, "SECOND_PERSON_REQUIRED");
    await d.ok(d.post("/payments/confirm", { txId: intent.id, utr: "UTR123456789" }, "reviewer"));
    assert.equal((await d.read("/money")).neutralFundBalanceInr, 9.9);
    await d.ok(d.post("/fraud-flag"));
    assert.ok((await d.read("/readiness")).reasons.includes("HOLD:FRAUD_REPORTED"));
  } finally { await d.app.close(); }
});

test("an official record that leaves out an heir alerts everyone", async () => {
  const d = await desk();
  try {
    const before = d.telephony.sms.length;
    const done = await d.ok(d.post("/official-outcome", { mrNumber: "MR-1/2026", officialDatePrinted: "09-12-2026", officialHeirTokens: ["H1"] }, "reviewer"));
    assert.equal(done.status, "HEIRS_OMITTED");
    assert.equal(d.telephony.sms.length - before, 3);
    assert.deepEqual((await d.read("/upgrades")).postMutation[0].omittedHeirTokens, ["H2", "H3"]);
  } finally { await d.app.close(); }
});

test("the six upgrade agents answer in their schemas and a repeat costs nothing", async () => {
  const d = await desk();
  try {
    await d.ok(d.post("/spatial", { rtcGross: extent(2), akarbandGross: extent(2), kharabAGuntas: 0, kharabBGuntas: 0, hissaDemarcated: true, multiOwner: false,
      soilClass: "DRY", irrigation: "RAINFED", roadAccess: "CART_TRACK", ptclGrantFlag: false, col11EncumbranceInr: 0, col12CultivatorMismatch: false }));
    await d.ok(d.post("/price", { guidancePerAcreInr: 500_000, guidanceSource: "typed", localCompRatio: null, nComps: 0 }));
    for (const agent of upgradeAgentKeys) {
      const transcript = agent === "voice_triage" ? { heirToken: "H2", language: "en", sttTranscript: "someone is missing" } : undefined;
      const done = await d.ok(d.post("/agents", { agent, ...(transcript ? { transcript } : {}) }, agent === "voice_triage" ? "central" : "operator"));
      assert.equal(done.status, "SUGGESTED", agent);
    }
    const calls = () => d.store.list(orgPath("org-a") + "/aiCalls", { limit: 50 });
    const made = (await calls()).length;
    await d.ok(d.post("/agents", { agent: "gap_audit" }));
    assert.equal((await calls()).length, made, "the same question is answered from the cache");
  } finally { await d.app.close(); }
});

test("outreach can require a first payment only when the host switches it on", async () => {
  const d = await desk({ ...config, requireRetainer: true });
  try {
    assert.equal((await d.post("/outreach/start")).json().error.code, "RETAINER_REQUIRED");
  } finally { await d.app.close(); }
});

// ---------- The three ways a file could be faked ----------
test("outside practice mode, staff cannot press keys for a heir", async () => {
  const d = await desk();
  const hosted: Config = { ...config, mode: "HOSTED_FIXTURE", hosts: ["localhost:80"] };
  const outside = await desk(hosted).catch(() => undefined);
  try {
    assert.deepEqual(await d.call(d.ids.H2!, ["1"]), ["ITEM_ANYONE_MISSING"], "practice mode still works");
    if (outside) assert.equal((await outside.post("/persons/" + outside.ids.H2 + "/simulate-call")).json().error.code, "SIMULATOR_NOT_ALLOWED");
    assert.ok(outside, "a hosted desk must start for this check");
  } finally { await d.app.close(); await outside?.app.close(); }
});

test("one operator alone cannot make a heir heard and confirmed", async () => {
  const d = await desk();
  const status = async () => ((await d.read("/persons")).items as { displayToken: string; contactStatus: string }[]).find(row => row.displayToken === "H2")!.contactStatus;
  const visit = (value: string, over: object = {}) => ({ personId: d.ids.H2, heirCodeOk: false, referee: false, consent: false,
    answers: [{ itemCode: "ANYONE_MISSING", value }, { itemCode: "ANYONE_WRONG", value: "NONE" }], ...over });
  try {
    assert.equal((await d.post("/statements/in-person", visit("NONE"))).json().error.code, "IDENTITY_PROOF_REQUIRED");
    assert.equal((await d.post("/statements/in-person", visit("NONE", { referee: true }))).json().error.code, "IDENTITY_PROOF_REQUIRED", "a referee needs a name");
    const made = await d.ok(d.post("/statements/in-person", visit("NONE", { referee: true, refereeName: "Ward member" })));
    assert.equal(made.status, "AWAITING_SECOND_PERSON");
    assert.equal(await status(), "PENDING_PRIVATE_CONFIRMATION");
    assert.equal((await d.post("/statements/" + made.id + "/confirm-visit")).statusCode, 403, "the operator cannot confirm");
    await d.ok(d.post("/statements/" + made.id + "/confirm-visit", {}, "reviewer"));
    assert.equal(await status(), "HEARD_CONFIRMED");
    await d.ok(d.post("/statements/in-person", visit("DISPUTE")));
    assert.equal(await status(), "OBJECTION_PENDING", "a dispute counts at once");
  } finally { await d.app.close(); }
});

// ---------- A missing heir, a second case, a buried objection ----------
test("a person left out can be added, and the file is not complete until the list is redone", async () => {
  const d = await desk();
  try {
    await d.ok(d.post("/family/add", { kin: "CHILD", sex: "F", alive: "ALIVE", language: "kn", minor: false, elderly: false, ownPhone: true }));
    const people = (await d.read("/persons")).items as { displayToken: string }[];
    assert.deepEqual(people.map(row => row.displayToken), ["H1", "H2", "H3", "H4"]);
    assert.deepEqual((await d.read("/readiness")).reasons, ["RULES_NOT_RUN"]);
    await d.ok(d.post("/rules/run"));
    assert.ok((await d.read("/readiness")).reasons.includes("HEIR_NOT_STARTED:H4"));
  } finally { await d.app.close(); }
});

test("one open case per parcel, and an objection follows the land", async () => {
  const d = await desk();
  try {
    assert.equal((await d.open(land, "parcel-case-0001")).statusCode, 201);
    const again = await d.open({ ...land, village: " demo ", hissaNumber: "2-a" }, "parcel-case-0002");
    assert.equal(again.json().error.code, "PARCEL_HAS_OPEN_CASE", "typing it differently does not make new land");
  } finally { await d.app.close(); }
});

test("staff cannot talk an objection away; only a central reviewer can end it, and it still needs confirming", async () => {
  const d = await desk();
  const visit = (value: string) => ({ personId: d.ids.H2, heirCodeOk: true, referee: false, consent: false,
    answers: [{ itemCode: "ANYONE_MISSING", value }, { itemCode: "ANYONE_WRONG", value: "NONE" }] });
  try {
    await d.ok(d.post("/statements/in-person", visit("DISPUTE")));
    assert.equal((await d.post("/statements/in-person", visit("NONE"))).json().error.code, "OBJECTION_STANDS");
    assert.equal((await d.post("/withdraw", { reason: "OPERATOR_REQUEST", authorized: true })).json().error.code, "OBJECTION_STANDS", "an objected case cannot simply be dropped");
    assert.equal((await d.post("/persons/" + d.ids.H2 + "/withdraw-objection", { reference: "letter from the heir" })).statusCode, 403);
    await d.ok(d.post("/persons/" + d.ids.H2 + "/withdraw-objection", { reference: "letter from the heir" }, "central"));
    assert.equal((await d.read("/persons")).items[1].contactStatus, "HEARD_NOT_CONFIRMED");
    assert.equal((await d.ok(d.post("/statements/in-person", visit("NONE")))).status, "AWAITING_SECOND_PERSON");
  } finally { await d.app.close(); }
});

// ---------- The family's own page ----------
test("a family member sees their own file by phone code, can object, and can learn nothing else", async () => {
  const d = await desk();
  const call = (url: string, payload: object) => d.app.inject({ method: "POST", url: "/v1/public/my-land/" + url, payload });
  try {
    const stranger = (await call("code", { org: "org-a", phone: "9845000099" })).json();
    assert.deepEqual(stranger, { ok: true }, "an unknown number gets the same plain answer");
    const code = (await call("code", { org: "org-a", phone: "9845000002" })).json().practiceCode as string;
    const wrong = code === "000000" ? "111111" : "000000";
    assert.equal((await call("open", { org: "org-a", phone: "9845000002", code: wrong })).statusCode, 401);
    assert.equal((await call("open", { org: "org-a", phone: "9845000001", code })).statusCode, 401, "a code opens only its own number");
    const opened = await call("open", { org: "org-a", phone: "9845000002", code });
    assert.equal(opened.statusCode, 200, opened.body);
    assert.equal(opened.json().files[0].yourCode, "H2");
    assert.doesNotMatch(opened.body, /"H1"|"H3"|98450/, "nothing about other heirs, no numbers");
    assert.equal((await call("open", { org: "org-a", phone: "9845000002", code })).statusCode, 401, "a code works once");

    const { token, files } = opened.json();
    assert.equal((await call("concern", { org: "org-a", token: "f".repeat(64), caseId: files[0].caseId, concern: "OBJECT" })).statusCode, 401);
    assert.equal((await call("concern", { org: "org-a", token, caseId: files[0].caseId, concern: "OBJECT" })).statusCode, 200);
    assert.equal((await d.read("/persons")).items[1].contactStatus, "OBJECTION_PENDING");

    await call("code", { org: "org-a", phone: "9845000002" });
    await call("code", { org: "org-a", phone: "9845000002" });
    assert.deepEqual((await call("code", { org: "org-a", phone: "9845000002" })).json(), { ok: true }, "three codes a day");
  } finally { await d.app.close(); }
});

test("online with no phone provider the family page sends nothing and says so", async () => {
  const d = await desk({ ...config, mode: "HOSTED_FIXTURE", hosts: ["localhost:80"] });
  try {
    const answer = await d.app.inject({ method: "POST", url: "/v1/public/my-land/code", payload: { org: "org-a", phone: "9845000002" } });
    assert.equal(answer.json().error.code, "CODE_CANNOT_BE_SENT");
  } finally { await d.app.close(); }
});

// ---------- The audit's points ----------
test("a family tree that disagrees holds the file, a title defect blocks every figure, and phone answers are not called verified", async () => {
  const d = await desk();
  try {
    await d.ok(d.post("/spatial", { rtcGross: extent(2), akarbandGross: extent(2), kharabAGuntas: 0, kharabBGuntas: 0, hissaDemarcated: true, multiOwner: false,
      soilClass: "DRY", irrigation: "RAINFED", roadAccess: "VILLAGE_TAR", ptclGrantFlag: false, col11EncumbranceInr: 0, col12CultivatorMismatch: false }));
    await d.ok(d.post("/price", { guidancePerAcreInr: 3_000_000, guidanceSource: "typed", localCompRatio: null, nComps: 0 }));
    await d.ok(d.post("/filing", { treeAttestationNo: "NK-1", treeMembers: 4, signedRtc: true }));
    let view = await d.read("/upgrades");
    assert.equal(view.treeMismatch, true);
    assert.ok((await d.read("/readiness")).reasons.includes("HOLD:FAMILY_TREE_MISMATCH"));
    await d.ok(d.post("/filing", { treeMembers: 3, civilSuit: true }));
    view = await d.read("/upgrades");
    assert.ok(!(await d.read("/readiness")).reasons.includes("HOLD:FAMILY_TREE_MISMATCH"));
    assert.equal(view.result.hardBlock, true);
    assert.match(view.result.blockReason, /title defect/);
    assert.equal(view.transferCost, null);
    await d.call(d.ids.H2!, ["1", "1", "1", "1"]);
    view = await d.read("/upgrades");
    assert.equal(view.heirs.find((heir: { token: string }) => heir.token === "H2").assurance, "PHONE_ONLY");
    const pack = (await d.ok(d.post("/dossiers/advocate-exception"))).sealed.payload;
    assert.deepEqual(pack.exceptions, [{ code: "civilSuit", blocks: true }]);
    assert.ok(pack.limits.includes("LIMIT_NOT_CONSENT"));
  } finally { await d.app.close(); }
});
