import { verify } from "node:crypto";
import { LocalLogSigner } from "../apps/api/adapters/signer.js";
import { callsUsed } from "../packages/domain/outreach.js";
import { compare, findMentions, merge, quoted, read } from "../packages/domain/missingHeir.js";
import { nextStep } from "../packages/domain/outreach.js";
import { contactStatuses, type CaseRecord } from "../packages/contracts/model.js";
import { succession } from "../packages/domain/succession.js";
import { createHash } from "node:crypto";
import { callerIp, createGuard } from "../apps/desk-web/guard.js";
import { capFigures, disputeNext, fromHectare, partitionCheck } from "../packages/domain/v2/paperwork.js";
import { Speak } from "../apps/api/speak.js";
import { readFileSync } from "node:fs";
import { realCases, similarCases, situations, situationsOf } from "../packages/domain/v2/realCases.js";
import { saleEvidence } from "../packages/domain/v2/sales.js";
import { summarise } from "../apps/api/field.js";
import { syncFamily } from "../apps/api/adapters/graph.js";
import { digipin } from "../packages/domain/v2/digipin.js";
import { jurisdiction, stateCodes } from "../packages/domain/v2/states.js";
import { offPlan, upgradeFixtures } from "../packages/contracts/upgradeAgents.js";
import { conversionFloor, daysSince, exceptions, nextSteps } from "../packages/domain/v2/filing.js";
import { maskDuress } from "../packages/domain/protected.js";
import { readiness } from "../packages/domain/readiness.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApp } from "../apps/api/app.js";
import { loadConfig, type Config } from "../apps/api/config.js";
import { guardText, ocrImage } from "../apps/api/adapters/ocr.js";
import { damagedScan } from "../fixtures/damaged-scans.js";
import { StoreTaskQueue } from "../apps/api/adapters/tasks.js";
import { FakeTelephony } from "../apps/api/adapters/telephony/fake.js";
import { orgPath } from "../apps/api/core.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { LiRAError } from "../packages/contracts/errors.js";
import { inventedFigures, upgradeAgentKeys } from "../packages/contracts/upgradeAgents.js";
import { diffDocument } from "../packages/domain/v2/documents.js";
import { buildTwin, simulateTwin } from "../packages/domain/v2/digitalTwin.js";
import { evidenceFingerprint, evidenceImpact, type EvidenceNode } from "../packages/domain/v2/evidenceDependencies.js";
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

test("digital twin scenarios explain changes and do not mutate the case", async () => {
  const d = await desk();
  try {
    const before = await d.read("/upgrades");
    assert.equal(before.digitalTwin.people.length, 3);
    assert.equal(before.digitalTwin.synthetic, true);
    assert(before.digitalTwin.issues.some((row: { code: string }) => row.code === "SOURCE_VERIFICATION_REQUIRED"));
    const current = await d.app.inject({ method: "POST", url: d.path + "/what-if", payload: { goal: "LOAN", change: "CURRENT" },
      headers: { authorization: "Bearer " + tokenOf("operator") } });
    const altered = await d.app.inject({ method: "POST", url: d.path + "/what-if", payload: { goal: "LOAN", change: "ADD_MISSING_HEIR" },
      headers: { authorization: "Bearer " + tokenOf("operator") } });
    assert.equal(current.statusCode, 200, current.body);
    assert.equal(altered.statusCode, 200, altered.body);
    assert.equal(altered.json().steps.length, current.json().steps.length + 1);
    assert.equal((await d.read("/upgrades")).version, before.version);
    await d.ok(d.post("/evidence-baseline"));
    assert.equal((await d.read("/upgrades")).evidenceLoop.impact.status, "CURRENT");
    await d.store.transaction(async tx => {
      const path = orgPath("org-a") + "/cases/" + d.path.split("/").at(-1)! + "/v2/filing";
      tx.put(path, { id: "filing", courtSearch: true });
    });
    const changed = await d.read("/upgrades");
    assert.equal(changed.evidenceLoop.impact.status, "REVIEW_REQUIRED");
    assert.equal(changed.evidenceLoop.history.length, 1);
    assert(changed.evidenceLoop.impact.alerts.some((alert: { conclusionId: string }) => alert.conclusionId === "CASE_PACKET"));
    const outsider = await d.app.inject({ method: "POST", url: d.path + "/what-if", payload: { goal: "LOAN", change: "CURRENT" } });
    assert.equal(outsider.statusCode, 401);
    assert.equal(simulateTwin(buildTwin({ people: [], sources: [], documents: [] }), "SALE").status, "NEEDS_REVIEW");
  } finally { await d.app.close(); }
});

test("collective review is central-only and closure requires official evidence", async () => {
  const d = await desk();
  try {
    const central = await d.app.inject({ url: d.path + "/collective", headers: { authorization: "Bearer " + tokenOf("central") } });
    assert.equal(central.statusCode, 200, central.body);
    assert.equal(central.json().candidates.length, 0);
    const operator = await d.app.inject({ url: d.path + "/collective", headers: { authorization: "Bearer " + tokenOf("operator") } });
    assert.equal(operator.statusCode, 403);
    const closure = await d.post("/closure-review", {}, "central");
    assert.equal(closure.statusCode, 422, closure.body);
    assert.equal(closure.json().error.code, "CASE_CLOSURE_EVIDENCE_INCOMPLETE");
  } finally { await d.app.close(); }
});

test("collective review scans beyond one page and only groups exact verified sources", async () => {
  const d = await desk();
  try {
    const caseId = d.path.split("/").at(-1)!;
    const base = await d.store.get<CaseRecord>(orgPath("org-a") + "/cases/" + caseId);
    assert.ok(base);
    await d.store.transaction(async tx => {
      for (let i = 0; i < 501; i++) {
        const id = "group-" + String(i).padStart(4, "0");
        tx.put(orgPath("org-a") + "/cases/" + id, { ...base, id, material: { ...base.material, input: { ...base.material.input, parcel: { ...land, hissaNumber: String(i) } },
          sources: [{ id: "source-" + i, kind: "SKETCH", assurance: "AUTHORIZED_VERIFIED_SOURCE", issuer: "Survey", reference: "REF-42",
            version: i === 500 ? "different" : "1", issuedOn: "2026-12-01", dateText: "2026-12-01" }] } });
      }
    });
    const result = await d.read("/collective", "central");
    assert.equal(result.examinedCases, 502);
    assert.equal(result.truncated, false);
    assert.equal(result.candidates.length, 1);
    assert.equal(result.candidates[0].count, 500);
  } finally { await d.app.close(); }
});

test("central shared-source decision persists and disappears when the link changes", async () => {
  const d = await desk();
  try {
    const caseId = d.path.split("/").at(-1)!;
    const path = orgPath("org-a") + "/cases/" + caseId;
    const base = await d.store.get<CaseRecord>(path);
    assert.ok(base);
    const source = { id: "S1", kind: "SKETCH", assurance: "AUTHORIZED_VERIFIED_SOURCE", issuer: "Survey", reference: "SK-42", version: "1", issuedOn: "2026-12-01", dateText: "2026-12-01" };
    await d.store.transaction(async tx => {
      tx.put(path, { ...base, material: { ...base.material, input: { ...base.material.input, parcel: land }, sources: [source] } });
      tx.put(orgPath("org-a") + "/cases/second", { ...base, id: "second", material: { ...base.material, input: { ...base.material.input, parcel: { ...land, hissaNumber: "2B" } }, sources: [source] } });
    });
    const group = (await d.read("/collective", "central")).candidates[0];
    assert.equal(group.count, 2);
    const review = await d.post("/collective/review", { candidateId: group.id, decision: "SHARED_SOURCE_CONFIRMED", note: "Checked source reference" }, "central");
    assert.equal(review.statusCode, 200, review.body);
    assert.equal((await d.read("/collective", "central")).candidates[0].review.status, "CURRENT");
    await d.store.transaction(async tx => {
      const second = await tx.get<CaseRecord>(orgPath("org-a") + "/cases/second");
      assert.ok(second);
      tx.put(orgPath("org-a") + "/cases/second", { ...second, material: { ...second.material, sources: [{ ...source, version: "2" }] } });
    });
    const changed = await d.read("/collective", "central");
    assert.equal(changed.candidates.length, 0);
    assert.equal(changed.staleReviews.length, 1);
    assert.deepEqual(changed.staleReviews[0].caseIds, [caseId, "second"].sort());
    const affected = await d.app.inject({ url: root + "/cases/second/upgrades", headers: { authorization: "Bearer " + tokenOf("central") } });
    assert.equal(affected.statusCode, 200, affected.body);
    assert.equal(affected.json().collectiveCaseAlerts[0].status, "RECHECK_SOURCE");
  } finally { await d.app.close(); }
});

test("impact dashboard separates synthetic measurements from recorded observations", async () => {
  const d = await desk();
  try {
    const payload = { provenance: "SYNTHETIC", repeatVisitsBefore: 4, repeatVisitsAfter: 1, staffMinutesBefore: 90, staffMinutesAfter: 30,
      householdCostBeforeInr: 500, householdCostAfterInr: 150, note: "Generated demonstration" };
    assert.equal((await d.post("/impact-measurement", payload, "central")).statusCode, 200);
    const synthetic = (await d.read("/collective", "central")).impact;
    assert.equal(synthetic.syntheticReports, 1);
    assert.equal(synthetic.visitsSaved, null);
    assert.equal((await d.post("/impact-measurement", { ...payload, provenance: "OBSERVED", note: "Reviewed receipts" }, "central")).statusCode, 200);
    const observed = (await d.read("/collective", "central")).impact;
    assert.equal(observed.observedReports, 1);
    assert.equal(observed.visitsSaved, 3);
    assert.equal(observed.householdCostsAvoidedInr, 350);
  } finally { await d.app.close(); }
});

test("office return reasons and second reviewer comparison require provenance", async () => {
  const d = await desk();
  try {
    const returned = await d.post("/office-return", { code: "MISSING_RTC", provenance: "SYNTHETIC", note: "Fictional office return" }, "central");
    assert.equal(returned.statusCode, 200, returned.body);
    assert.equal((await d.read("/collective", "central")).returnReasons[0].synthetic, 1);
    const payload = { provenance: "OBSERVED", repeatVisitsBefore: 3, repeatVisitsAfter: 1, staffMinutesBefore: 90, staffMinutesAfter: 30,
      householdCostBeforeInr: 500, householdCostAfterInr: 150, householdTravelMinutesBefore: 80, householdTravelMinutesAfter: 20, note: "Before and after receipts" };
    assert.equal((await d.post("/impact-measurement", payload, "central")).statusCode, 200);
    assert.equal((await d.read("/collective", "central")).manualComparison.pairedCases, 0);
    const self = await d.post("/impact-second-review", { evidenceReference: "Receipts R1 and R2" }, "central");
    assert.equal(self.statusCode, 422, self.body);
    const other = await d.post("/impact-second-review", { evidenceReference: "Receipts R1 and R2" }, "central2");
    assert.equal(other.statusCode, 200, other.body);
    const report = await d.read("/collective", "central");
    assert.equal(report.manualComparison.pairedCases, 1);
    assert.equal(report.measuredImpact.observed.householdTravelMinutesSaved, 60);
  } finally { await d.app.close(); }
});

test("reported cultivation and office conflicts stay separate from official ownership", async () => {
  const d = await desk();
  try {
    const saved = await d.post("/cultivation", { asOf: "2026-12-01", description: "Family reports using north field", source: "family interview" });
    assert.equal(saved.statusCode, 200, saved.body);
    const view = await d.read("/upgrades");
    assert.equal(view.cultivation[0].status, "REPORTED_USE_ONLY");
    assert.equal(view.valuationRange.status, "ABSTAINED");
    for (const [office, requirement] of [["Desk A", "RTC 30 years"], ["Desk B", "RTC 10 years"]]) {
      const result = await d.post("/office-return", { code: "RTC_CHECK", provenance: "OBSERVED", note: "Fictional test", office, requirement }, "central");
      assert.equal(result.statusCode, 200, result.body);
    }
    assert.equal((await d.read("/collective", "central")).requirementConflicts[0].code, "RTC_CHECK");
  } finally { await d.app.close(); }
});

test("evidence dependency engine flags changed or removed support without exposing raw values", () => {
  const before: EvidenceNode[] = [{ id: "rtc", kind: "DOCUMENT", fingerprint: evidenceFingerprint({ area: "2.00" }), label: "RTC" },
    { id: "valuation", kind: "VALUATION", fingerprint: "v1", label: "Indicative value" }];
  const after: EvidenceNode[] = [{ ...before[0]!, fingerprint: evidenceFingerprint({ area: "1.75" }) }, before[1]!];
  const result = evidenceImpact(before, after, [{ evidenceId: "rtc", conclusionId: "valuation", reason: "parcel extent" }]);
  assert.deepEqual(result.changed, ["rtc"]);
  assert.equal(result.alerts[0]?.conclusionId, "valuation");
  assert.equal(JSON.stringify(result).includes("1.75"), false);
  assert.equal(evidenceImpact(before, before, []).status, "CURRENT");
});

test("sealed dossier becomes changed after a filing edit and a new UI baseline cannot restore it", async () => {
  const d = await desk();
  try {
    const sealed = (await d.ok(d.post("/dossiers/advocate-exception"))).sealed;
    await d.ok(d.post("/filing", { courtSearch: true }));
    await d.ok(d.post("/evidence-baseline"));
    const check = await d.app.inject({ url: "/v1/public/verify/" + sealed.hash });
    assert.equal(check.statusCode, 200, check.body);
    assert.equal(check.json().liveStatus, "CHANGED_SINCE_SEALED");
  } finally { await d.app.close(); }
});

test("A.GG.AA is read as guntas, never as a decimal", () => {
  assert.equal(toAcres(extent(1, 21)), 1.525);
  const r = reconcile({ rtcGross: extent(4), akarbandGross: extent(3, 20), kharabAGuntas: 4, kharabBGuntas: 12, hissaDemarcated: false, multiOwner: true, registry: "BHOOMI_RTC" });
  assert.deepEqual([r.legalGrossAcres, r.effectiveProductiveAcres, r.requiresDurasti, r.requiresPhodiOr11E, r.recommendedSurveyRoute], [3.5, 3.125, true, true, "AC_SEC_136_3_DURASTI"]);
  assert.equal(reconcile({ rtcGross: extent(0, 12), akarbandGross: extent(0, 12), kharabAGuntas: 0, kharabBGuntas: 0, hissaDemarcated: true, multiOwner: false, registry: "ESWATHU_GP", eswathuForm: "FORM_11B" }).smallPlotSiteRuleTriggered, true);
});

test("kharab area beyond gross extent is flagged and cannot enlarge productive area", () => {
  const spatial = { rtcGross: extent(1), akarbandGross: extent(1), kharabAGuntas: 400, kharabBGuntas: 0,
    hissaDemarcated: true, multiOwner: false, registry: "BHOOMI_RTC" as const };
  const result = reconcile(spatial);
  assert.equal(result.invalidKharab, true);
  assert.ok(result.effectiveProductiveAcres <= result.legalGrossAcres);
  assert.ok(priceReadiness(parcel(spatial)).effectiveAcres <= 1);
  assert.equal(reconcile({ ...spatial, kharabAGuntas: 40 }).invalidKharab, false);
});

// The five reference parcels. The specification gives the results; the guidance rates and sale ratios below were chosen to reproduce them.
test("benchmark 1, Mandya clean canal land", () => {
  const r = priceReadiness(parcel({}));
  assert.equal(r.guidanceFloorInr, 4_500_000);
  near(r.distressLowInr, 4_508_000, "low"); near(r.realizableMidInr, 5_474_000, "mid"); near(r.adjustedHighInr, 6_439_000, "high"); near(r.safeLoanCeilingInr, 3_010_000, "loan");
  assert.deepEqual([r.confidenceScore, r.confidenceBand, r.lenderVerdict.startsWith("PAPERS LOOK READY")], [90, "HIGH", true]);
});
test("benchmark 2, Tumakuru with an unreached sister", () => {
  const r = priceReadiness(parcel({ rtcGross: extent(3, 10), akarbandGross: extent(3, 10), kharabAGuntas: 5, hissaDemarcated: false, guidancePerAcreInr: 800_000, irrigation: "BOREWELL",
    localCompRatio: 1.025, nComps: 2, heirsStatus: "UNREACHED", existingEncumbranceInr: 150_000 }));
  assert.equal(r.effectiveAcres, 3.156);
  assert.equal(r.totalHaircutPct, 48);
  near(r.distressLowInr, 996_000, "low"); near(r.realizableMidInr, 1_209_000, "mid"); near(r.adjustedHighInr, 1_422_000, "high"); near(r.netRealizableEquityInr, 1_059_000, "equity");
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
  assert.ok(legalGates({ ...base, religion: "CHRISTIAN", will: "YES" }).warnings.includes("PROBATE_OPTIONAL"));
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
const seats = { stranger: "OPERATOR", operator: "OPERATOR", central: "CENTRAL_REVIEWER", central2: "CENTRAL_REVIEWER", safety: "SAFETY_LEAD", reviewer: "REVIEWER" } as const;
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
  /** `proves` presses the key the last question names, as a heir who means yes would. */
  const call = async (personId: string, keys: string[], proves = true) => {
    const started = await ok(post("/persons/" + personId + "/simulate-call"));
    const prompts: string[] = [];
    for (const digits of keys) {
      const step = await app.inject({ method: "POST", url: path + "/simulate-step", payload: { attemptToken: started.attemptToken, digits }, headers: { authorization: "Bearer " + tokenOf("operator") } });
      assert.equal(step.statusCode, 200, step.body);
      prompts.push(step.json().prompt);
      const asked = proves ? /^CHECK_PRESS_([2-7])$/.exec(step.json().prompt)?.[1] : undefined;
      if (asked) {
        const answer = await app.inject({ method: "POST", url: path + "/simulate-step", payload: { attemptToken: started.attemptToken, digits: asked }, headers: { authorization: "Bearer " + tokenOf("operator") } });
        assert.equal(answer.statusCode, 200, answer.body);
        prompts.push(answer.json().prompt);
      }
    }
    return prompts;
  };
  const open = (parcel: object, key_: string) => app.inject({ method: "POST", url: root + "/cases", headers: { authorization: "Bearer " + tokenOf("operator"), "idempotency-key": key_ },
    payload: { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "test-v1", parcel } });
  return { app, store, telephony, tasks, time, ids, read, post, ok, call, open, path };
}

test("notice before questions, and only a completed read-back marks an heir heard", async () => {
  const d = await desk();
  try {
    assert.deepEqual(await d.call(d.ids.H2!, ["2"]), ["OPENING_SAFETY_DPDP"], "no question is asked without consent");
    const prompts = await d.call(d.ids.H2!, ["1", "1", "1", "1"]);
    assert.deepEqual(prompts, ["ITEM_ANYONE_MISSING", "ITEM_ANYONE_WRONG", "READBACK_CONFIRM", prompts[3]!, "CONSENT_RECORD_RETAIN_ALERT"]);
    assert.match(prompts[3]!, /^CHECK_PRESS_[2-7]$/);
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

test("provider call references are encrypted in storage and visible only to central reviewers", async () => {
  const d = await desk();
  try {
    await d.ok(d.post("/outreach/start"));
    const runDue = async () => {
      for (const task of await d.tasks.take(d.time.now)) {
        const result = await d.app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": config.webhookToken }, payload: task });
        assert.equal(result.statusCode, 200, result.body);
        await d.tasks.finish(task, true);
      }
    };
    await runDue();
    d.time.now = "2026-12-09T06:10:00.000Z";
    await runDue();
    const caseId = d.path.split("/").at(-1)!;
    const attempts = await d.store.list<{ channel: string; providerRefCipher?: string; providerRefHash?: string }>(orgPath("org-a") + "/cases/" + caseId + "/attempts", { limit: 100 });
    const call = attempts.find(row => row.channel === "PUSH_CALL");
    assert.ok(call?.providerRefCipher && call.providerRefHash);
    assert.doesNotMatch(call.providerRefCipher, /fake-call/);
    assert.doesNotMatch(JSON.stringify(await d.read("/outreach")), /fake-call/);
    assert.match(JSON.stringify(await d.read("/outreach", "central")), /fake-call/);
  } finally { await d.app.close(); }
});

test("an uncertain SMS is not resent and requires a central reviewer to reconcile it", async () => {
  const d = await desk();
  try {
    let calls = 0, token = "";
    d.telephony.sendSms = async input => { calls++; token = input.attemptToken; throw new Error("provider connection lost"); };
    await d.ok(d.post("/outreach/start"));
    const task = (await d.tasks.take(d.time.now))[0]!;
    const deliver = () => d.app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": config.webhookToken }, payload: task });
    assert.equal((await deliver()).statusCode, 500);
    assert.equal((await deliver()).statusCode, 200);
    assert.equal(calls, 1, "retry never sends a second message");
    d.time.now = "2026-12-09T06:03:00.000Z";
    const view = await d.read("/outreach", "central");
    const attempt = view.items.flatMap((row: { attempts?: { id: string; channel: string; deliveryUncertain?: boolean }[] }) => row.attempts ?? [])
      .find((row: { channel: string }) => row.channel === "SMS_HEADSUP");
    assert.equal(attempt.deliveryUncertain, true);
    assert.equal((await d.post(`/attempts/${attempt.id}/reconcile-sms`, { outcome: "NOT_SENT" })).statusCode, 403);
    await d.ok(d.post(`/attempts/${attempt.id}/reconcile-sms`, { outcome: "NOT_SENT" }, "central"));
    const late = await d.app.inject({ method: "POST", url: "/v1/sms/fake/status", headers: { "x-lira-webhook-token": config.webhookToken }, payload: { attemptToken: token, status: "delivered" } });
    assert.equal(late.statusCode, 200);
    const repeated = await d.app.inject({ method: "POST", url: "/v1/sms/fake/status", headers: { "x-lira-webhook-token": config.webhookToken }, payload: { attemptToken: token, status: "delivered" } });
    assert.equal(repeated.statusCode, 200);
    const caseId = d.path.split("/").at(-1)!;
    assert.equal((await d.store.get<{ outcome: string }>(orgPath("org-a") + "/cases/" + caseId + "/attempts/" + attempt.id))?.outcome, "NOT_SENT");
    const central = await d.read("/outreach", "central");
    const reviewed = central.items.flatMap((row: { attempts?: { id: string; deliveryConflict?: unknown }[] }) => row.attempts ?? [])
      .find((row: { id: string }) => row.id === attempt.id);
    assert.deepEqual(reviewed.deliveryConflict, { recorded: "NOT_SENT", provider: "DELIVERED" });
    assert.doesNotMatch(JSON.stringify(await d.read("/outreach")), /deliveryConflict/);
    const audit = await d.store.list<{ kind: string; target: string }>(orgPath("org-a") + "/audit", { limit: 200 });
    assert.equal(audit.filter(row => row.kind === "SMS_PROVIDER_CONFLICT" && row.target === attempt.id).length, 1);
    assert.ok((await d.tasks.pending()).some(row => row.personId === task.personId));
  } finally { await d.app.close(); }
});

test("an SMS delivery callback arriving before the provider response resumes the ladder", async () => {
  const d = await desk();
  try {
    d.telephony.sendSms = async input => {
      const receipt = await d.app.inject({ method: "POST", url: "/v1/sms/fake/status", headers: { "x-lira-webhook-token": config.webhookToken }, payload: { attemptToken: input.attemptToken, status: "delivered" } });
      assert.equal(receipt.statusCode, 200, receipt.body);
      return { providerRef: "fake-sms-early" };
    };
    await d.ok(d.post("/outreach/start"));
    const task = (await d.tasks.take(d.time.now))[0]!;
    const result = await d.app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": config.webhookToken }, payload: task });
    assert.equal(result.statusCode, 200, result.body);
    await d.tasks.finish(task, true);
    assert.ok((await d.tasks.pending()).some(row => row.personId === task.personId), "a callback arriving first still schedules the next step");
    const caseId = d.path.split("/").at(-1)!;
    const attempts = await d.store.list<{ channel: string; outcome: string }>(orgPath("org-a") + "/cases/" + caseId + "/attempts", { limit: 100 });
    assert.equal(attempts.find(row => row.channel === "SMS_HEADSUP")?.outcome, "DELIVERED");
  } finally { await d.app.close(); }
});

test("an accepted SMS without a delivery callback can be reviewed after two minutes", async () => {
  const d = await desk();
  try {
    await d.ok(d.post("/outreach/start"));
    const task = (await d.tasks.take(d.time.now))[0]!;
    const result = await d.app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": config.webhookToken }, payload: task });
    assert.equal(result.statusCode, 200, result.body);
    await d.tasks.finish(task, true);
    const sent = d.telephony.sms[0]!;
    assert.ok(sent.providerRef);
    d.time.now = "2026-12-09T06:03:00.000Z";
    const view = await d.read("/outreach", "central");
    const attempt = view.items.flatMap((row: { attempts?: { id: string; channel: string; deliveryUncertain?: boolean; providerReference?: string }[] }) => row.attempts ?? [])
      .find((row: { channel: string }) => row.channel === "SMS_HEADSUP");
    assert.equal(attempt.deliveryUncertain, true);
    assert.equal(attempt.providerReference, sent.providerRef);
    await d.ok(d.post(`/attempts/${attempt.id}/reconcile-sms`, { outcome: "UNDELIVERED" }, "central"));
    const late = await d.app.inject({ method: "POST", url: "/v1/sms/fake/status", headers: { "x-lira-webhook-token": config.webhookToken }, payload: { attemptToken: sent.attemptToken, status: "delivered" } });
    assert.equal(late.statusCode, 200);
    const caseId = d.path.split("/").at(-1)!;
    assert.equal((await d.store.get<{ outcome: string }>(orgPath("org-a") + "/cases/" + caseId + "/attempts/" + attempt.id))?.outcome, "UNDELIVERED");
    assert.equal(d.telephony.sms.length, 1, "reviewing a pending delivery never resends the message");
  } finally { await d.app.close(); }
});

test("an uncertain call requires central review and a late callback cannot overwrite reconciliation", async () => {
  const d = await desk();
  try {
    const caseId = d.path.split("/").at(-1)!;
    const base = orgPath("org-a") + "/cases/" + caseId;
    const attemptToken = "uncertain-call-token-12345678";
    await d.store.transaction(async tx => {
      tx.put(base + "/attempts/uncertain", { id: "uncertain", personId: d.ids.H2, channel: "PUSH_CALL", preConsent: true,
        scheduledAt: d.time.now, startedAt: d.time.now, outcome: "QUEUED", costPaise: 0 });
      tx.put("attemptTokens/" + attemptToken, { id: attemptToken, org: "org-a", caseId, personId: d.ids.H2, attemptId: "uncertain" });
      const path = base + "/persons/" + d.ids.H2;
      const person = await tx.get<Record<string, unknown>>(path);
      tx.put(path, { ...person, ladder: { startedAt: d.time.now, spentPaise: 0 } });
    });
    assert.equal((await d.post("/attempts/uncertain/reconcile", { outcome: "FAILED" }, "central")).statusCode, 422);
    d.time.now = "2026-12-09T06:03:00.000Z";
    const view = await d.read("/outreach", "central");
    assert.equal(view.items.find((row: { personId: string }) => row.personId === d.ids.H2).attempts[0].deliveryUncertain, true);
    assert.equal((await d.post("/attempts/uncertain/reconcile", { outcome: "FAILED" })).statusCode, 403);
    await d.ok(d.post("/attempts/uncertain/reconcile", { outcome: "FAILED" }, "central"));
    await d.app.inject({ method: "POST", url: "/v1/telephony/fake/status", headers: { "x-lira-webhook-token": config.webhookToken }, payload: { attemptToken, status: "completed" } });
    assert.equal((await d.store.get<{ outcome: string }>(base + "/attempts/uncertain"))?.outcome, "FAILED");
    assert.ok((await d.tasks.pending()).some(row => row.personId === d.ids.H2));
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
    await d.ok(d.post("/price", { guidancePerAcreInr: 1_800_000, guidanceSource: "typed from the portal", sales: [1, 2, 3, 4, 5].map(n => ({ deedRef: "DEED-" + n, date: "2026-06-0" + n, acres: 1, guntas: 0, priceInr: 2_430_000, related: false, village: "Demo", landClass: "WET", source: "Synthetic deed" })) }));
    await d.ok(d.post("/price/approve", { guidancePerAcreInr: 1_800_000, salesReviewed: true }, "reviewer"));
    assert.equal((await d.read("/upgrades")).result.hardBlock, true, "an open hold blocks the figures");
    const blockedPacket = (await d.ok(d.post("/dossiers/bank-collateral"))).sealed.payload;
    assert.equal(blockedPacket.price.hardBlock, true);
    assert.equal(blockedPacket.price.guidanceFloorInr, null);
    assert.deepEqual(blockedPacket.sales, []);
    assert.equal(blockedPacket.evidence, null);
    assert.equal(blockedPacket.guidanceSource, null);
    const hold = (await d.read("/upgrades")).holds[0];
    assert.equal((await d.post("/holds/" + hold.id + "/release", {}, "operator")).statusCode, 403);
    await d.ok(d.post("/holds/" + hold.id + "/release", {}, "central"));
    assert.equal((await d.read("/upgrades")).result.hardBlock, false);

    const sealed = (await d.ok(d.post("/dossiers/bank-collateral"))).sealed;
    assert.equal(sealed.payload.readiness, "INCOMPLETE");
    assert.equal(sealed.payload.price, null);
    assert.deepEqual(sealed.payload.sales, []);
    assert.equal(sealed.payload.evidence, null);
    assert.equal(sealed.payload.guidanceSource, null);
    assert.match(sealed.hash, /^[a-f0-9]{64}$/);
    assert.equal(sealed.certificate.partB.hash, sealed.hash);
    const check = await d.app.inject({ url: "/v1/public/verify/" + sealed.hash });
    assert.equal(check.statusCode, 200, check.body);
    assert.doesNotMatch(check.body, /984500000|"H[1-9]"/, "the public check names nobody");
    assert.equal((await d.app.inject({ url: "/v1/public/verify/" + sealOf({ ...sealed.payload, readiness: "COMPLETE!" }, sealed.prevHash) })).statusCode, 404);
  } finally { await d.app.close(); }
});

test("dossier and guest snapshots stay consistent when a hold arrives between transactions", async () => {
  for (const target of ["dossier", "guest"] as const) {
    const d = await desk();
    try {
      const link = target === "guest" ? (await d.ok(d.post("/guest-links", { role: "BANK" }))).id : "";
      const original = d.store.transaction.bind(d.store);
      let injected = false;
      d.store.transaction = async callback => {
        const result = await original(callback);
        if (!injected) {
          injected = true;
          await original(async tx => tx.put(d.path.replace("/v1/", "") + "/holds/race", { id: "race", code: "TEST_RACE", at: d.time.now }));
        }
        return result;
      };
      const response = target === "guest"
        ? await d.app.inject({ url: "/v1/public/guest/" + link })
        : await d.app.inject({ method: "POST", url: d.path + "/dossiers/bank-collateral", payload: {}, headers: { authorization: "Bearer " + tokenOf("operator"), "idempotency-key": "dossier-race-test" } });
      assert.equal(response.statusCode, 200, response.body);
      const reasons = target === "guest" ? response.json().open : response.json().sealed.payload.reasons;
      assert.ok(!reasons.includes("TEST_RACE") && !reasons.includes("HOLD:TEST_RACE"), "the snapshot must predate the newly written hold");
      assert.ok((await d.read("/readiness")).reasons.includes("HOLD:TEST_RACE"), "the hold exists after the snapshot");
    } finally { await d.app.close(); }
  }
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

test("OCR-derived records require an explicit source-review attestation", async () => {
  const d = await desk();
  try {
    const input = { docType: "RTC_PAHANI", sha256: "b".repeat(64), aadhaarMaskingConfirmed: true, ocrProvider: "MOCK_PRACTICE", fields: {} };
    const rejected = await d.post("/documents", input);
    assert.equal(rejected.statusCode, 422);
    assert.equal(rejected.json().error.code, "SOURCE_REVIEW_REQUIRED");
    await d.ok(d.post("/documents", { ...input, sourceReviewConfirmed: true, sourceCapture: { sha256: "c".repeat(64), selectedAt: "2026-12-15T00:00:00.000Z" } }));
    const docs = (await d.read("/upgrades")).documents;
    assert.equal(docs.at(-1).sourceReviewConfirmed, true);
    assert.ok(docs.at(-1).sourceReviewedAt);
    assert.equal(docs.at(-1).sha256Hash, "b".repeat(64));
    assert.equal(docs.at(-1).sourceCapture.sha256, "c".repeat(64));
    assert.equal(docs.at(-1).sourceCapture.assurance, "CLIENT_REPORTED_UNVERIFIED");
  } finally { await d.app.close(); }
});

test("masked OCR keeps the submitted bytes and includes a separately enhanced view when requested", async () => {
  const base64 = (await damagedScan("42/2A")).toString("base64");
  let requests = 0;
  const result = await ocrImage({ apiKey: "fixture-only", model: "fixture" },
    { base64, mime: "image/png", enhanceFadedScan: true }, async (_url, request) => {
      requests++;
      const parts = JSON.parse(String(request?.body)).contents[0].parts;
      assert.match(parts[0].text, /\[unclear\]/);
      assert.equal(parts[1].inline_data.data, base64);
      assert.equal(parts[2].inline_data.mime_type, "image/png");
      assert.notEqual(parts[2].inline_data.data, base64);
      return Response.json({ candidates: [{ content: { parts: [{ text: "PARCEL: [unclear]" }] } }] });
    });
  assert.equal(requests, 1);
  assert.equal(result.text, "PARCEL: [unclear]");
});

test("state preparation scopes reviewer checks to case sources and invalidates them on evidence change", async () => {
  const d = await desk();
  try {
    const source = await d.ok(d.post("/sources/fixture", { fixtureId: "rtc-clean-v1" }));
    const profile = { ...facts(), state: "TS" };
    await d.ok(d.post("/land-profile", profile));
    const initial = await d.read("/upgrades");
    assert.equal(initial.profile.landRegistryType, "STATE_ROR");
    assert.equal(initial.statePreparation.portal, "https://bhubharati.telangana.gov.in/knowLandStatus");
    const input = { state: "TS", step: "RECORDS", sourceIds: [source.id] };
    assert.equal((await d.post("/state-workflow-review", input)).statusCode, 403);
    assert.equal((await d.post("/state-workflow-review", { ...input, state: "KA" }, "reviewer")).json().error.code, "STATE_WORKFLOW_CHANGED");
    assert.equal((await d.post("/state-workflow-review", { ...input, sourceIds: ["outside"] }, "reviewer")).json().error.code, "STATE_WORKFLOW_SOURCE_REQUIRED");
    await d.ok(d.post("/state-workflow-review", input, "reviewer"));
    assert.equal((await d.read("/upgrades")).statePreparation.steps[0].review.current, true);
    await d.ok(d.post("/land-profile", { ...profile, deceasedUnmutated: true }));
    assert.equal((await d.read("/upgrades")).statePreparation.steps[0].review.current, false);
    await d.ok(d.post("/land-profile", { ...profile, state: "TN" }));
    assert.equal((await d.read("/upgrades")).statePreparation.steps[0].review, null);
  } finally { await d.app.close(); }
});

test("offline document replay retains its original revision and deduplicates after lost replies", async () => {
  const d = await desk();
  try {
    const view = await d.read("/readiness");
    const send = (key: string) => d.app.inject({ method: "POST", url: d.path + "/documents",
      headers: { authorization: "Bearer " + tokenOf("operator"), "idempotency-key": key, "if-match": '"v' + view.version + '"' },
      payload: { ...record({}), sourceReviewConfirmed: true } });
    const first = await send("offline-record-001");
    assert.equal(first.statusCode, 201);
    const replay = await send("offline-record-001");
    assert.deepEqual(replay.json(), first.json());
    const conflict = await send("offline-record-002");
    assert.equal(conflict.statusCode, 412);
    assert.equal(conflict.json().error.code, "REVISION_CONFLICT");
    assert.equal((await d.read("/upgrades")).documents.length, 1);
  } finally { await d.app.close(); }
});

test("a payment needs two people, the fund takes a tenth, and a fraud report holds the file", async () => {
  const d = await desk();
  try {
    assert.equal((await d.post("/payments/upi-intent", { tier: "TIER_2_BANK_999", stage: "RETAINER" })).statusCode, 410);
    const id = "legacy-payment";
    await d.store.transaction(async tx => tx.put(orgPath("org-a") + "/paymentLedger/" + id,
      { id, caseId: d.path.split("/").at(-1), amountInr: 999, status: "PENDING", neutralFundAllocationInr: 99.9 }));
    await d.ok(d.post("/payments/confirm", { txId: id, utr: "UTR123456789" }));
    assert.equal((await d.post("/payments/confirm", { txId: id, utr: "UTR123456789" })).json().error.code, "SECOND_PERSON_REQUIRED");
    await d.ok(d.post("/payments/confirm", { txId: id, utr: "UTR123456789" }, "reviewer"));
    assert.equal((await d.read("/money")).neutralFundBalanceInr, 99.9);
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
      soilClass: "DRY", irrigation: "RAINFED", roadAccess: "CART_TRACK", ptclGrantFlag: false, col11EncumbranceInr: 0, col12CultivatorMismatch: false, parcel: land }));
    await d.ok(d.post("/price", { guidancePerAcreInr: 500_000, guidanceSource: "typed", sales: [1, 2, 3, 4, 5].map(n => ({ deedRef: "D-" + n, date: "2026-06-01", acres: 1, guntas: 0, priceInr: 500_000, related: false, village: "Demo", landClass: "DRY", source: "Synthetic deed" })) }));
    await d.ok(d.post("/price/approve", { guidancePerAcreInr: 500_000, salesReviewed: true }, "reviewer"));
    for (const agent of upgradeAgentKeys.filter(key => key !== "missing_heir")) {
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

test("outreach never requires a family retainer", async () => {
  const d = await desk({ ...config, requireRetainer: true });
  try {
    assert.equal((await d.post("/outreach/start")).statusCode, 200);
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
    assert.equal((await d.post("/statements/" + made.id + "/confirm-visit", {}, "reviewer")).json().error.code, "VISIT_PROOF_REQUIRED", "no visit on record: a tick box is not enough");
    await d.ok(d.post("/statements/" + made.id + "/confirm-visit", {}, "central"));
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

    const personPath = orgPath("org-a") + "/cases/" + files[0].caseId + "/persons/" + d.ids.H2;
    await d.store.transaction(async tx => {
      const person = await tx.get<Record<string, unknown>>(personPath);
      tx.put(personPath, { ...person, protected: true, duressAt: d.time.now });
    });
    const secondCode = (await call("code", { org: "org-a", phone: "9845000002" })).json().practiceCode;
    const protectedFile = (await call("open", { org: "org-a", phone: "9845000002", code: secondCode })).json().files[0];
    assert.equal(protectedFile.yourStatus, "PENDING_PRIVATE_CONFIRMATION");
    assert.equal(protectedFile.yourAnswers, undefined, "a shared phone must not expose earlier answers after duress");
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
    await d.ok(d.post("/price", { guidancePerAcreInr: 3_000_000, guidanceSource: "typed", sales: [] }));
    await d.ok(d.post("/price/approve", { guidancePerAcreInr: 3_000_000 }, "reviewer"));
    await d.ok(d.post("/filing", { treeAttestationNo: "NK-1", treeMembers: 4, signedRtc: true }));
    let view = await d.read("/upgrades");
    assert.equal(view.treeMismatch, true);
    assert.ok((await d.read("/readiness")).reasons.includes("HOLD:FAMILY_TREE_MISMATCH"));
    await d.ok(d.post("/filing", { treeMembers: 3, civilSuit: true }, "central"));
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

test("lapsed, gapped and unproven things do not pass", async () => {
  assert.equal(daysSince("2026-12-01", "2026-12-13T00:00:00Z"), 12);
  assert.deepEqual(nextSteps({ frozen: true, disputed: false, blocked: false, reasons: [], papersMissing: 0, priceWaiting: false, loanInr: 100_000 }), ["STEP_LEGAL_AID"]);
  assert.equal(conversionFloor("Udupi"), 3);
  assert.equal(conversionFloor("Mandya"), 5);
  assert.deepEqual(exceptions({}, { ptclGrantFlag: true, minor: true }).filter(row => row.blocks).map(row => row.code), ["ptclNoPermission", "minorNoOrder"]);
  const person = { protected: true, contactStatus: "NOT_REACHED_NOT_INFORMED", duressAt: "2026-12-13T00:00:00Z" };
  assert.deepEqual(maskDuress(person, "OPERATOR"), { ...person, protected: false, contactStatus: "PENDING_PRIVATE_CONFIRMATION" });
  assert.equal(maskDuress(person, "SAFETY_LEAD"), person);
  const made = readiness({ people: [{ id: "a", displayToken: "H1", contactStatus: "HEARD_CONFIRMED", heardAt: "2026-12-13T00:00:00Z", identityTier: "NONE" } as never], rules: { contactList: [{ personId: "a" }], openQuestions: [], routing: [] }, flags: [], freezes: [], confirmedAt: {} });
  assert.deepEqual(made.reasons, ["IDENTITY_NOT_PROVEN:H1"]);
});

test("state law pack, address code and the planner's limits", () => {
  assert.equal(stateCodes.length, 36);
  assert.equal(jurisdiction({ religion: "HINDU" }).needsAdvocate, false);
  assert.equal(jurisdiction({ state: "UP", religion: "HINDU" }).law, "LAW_UP_REVENUE");
  assert.equal(jurisdiction({ state: "MH", religion: "HINDU", scheduledTribe: true }).law, "LAW_TRIBAL_CUSTOM");
  assert.deepEqual(jurisdiction({ state: "TN", religion: "MUSLIM" }).notes, ["NOTE_SHARIAT_FARM"]);
  assert.ok(stateCodes.every(state => state === "KA" || jurisdiction({ state, religion: "HINDU" }).needsAdvocate));
  assert.equal(digipin(28.622788, 77.213033), "39J-49L-L8T4");
  assert.equal(digipin(0, 0), null);
  const input = { allowedSteps: ["STEP_LEGAL_AID", "STEP_REACH_HEIRS"] };
  assert.equal(offPlan(upgradeFixtures.case_planner(input), input), false);
  assert.equal(offPlan({ orderedSteps: [{ code: "STEP_REACH_HEIRS" }, { code: "STEP_LEGAL_AID" }] }, input), true);
  assert.equal(offPlan({ orderedSteps: [{ code: "STEP_LEGAL_AID" }, { code: "STEP_SELL" }] }, input), true);
});

test("a scanned test payment shows as paid, is never counted as money, and happens once", async () => {
  const d = await desk();
  try {
    assert.equal((await d.post("/payments/upi-intent", { tier: "TIER_2_BANK_999", stage: "RETAINER" })).statusCode, 410);
    const token = "a".repeat(32), id = "legacy-test-payment";
    await d.store.transaction(async tx => {
      tx.put("testPayments/" + token, { org: "org-a", caseId: d.path.split("/").at(-1), txId: id });
      tx.put(orgPath("org-a") + "/paymentLedger/" + id, { id, caseId: d.path.split("/").at(-1), status: "PENDING" });
    });
    const url = "/v1/public/test-pay/" + token;
    assert.equal((await d.app.inject({ method: "POST", url, payload: { outcome: "SUCCESS" } })).json().status, "TEST_PAID");
    assert.equal((await d.app.inject({ method: "POST", url, payload: { outcome: "FAILURE" } })).json().status, "TEST_PAID");
    const after = await d.read("/money");
    assert.equal(after.payments[0].status, "TEST_PAID");
    assert.equal(after.neutralFundBalanceInr, 0);
    assert.equal((await d.app.inject({ url: "/v1/public/test-pay/" + "0".repeat(32) })).statusCode, 404);
  } finally { await d.app.close(); }
});

test("the family graph sends tokens only and reports heirs through a dead parent", async () => {
  const sent: { url: string; body: string }[] = [];
  const fake = (async (url: string, init: { body: string }) => { sent.push({ url, body: init.body }); return new Response(JSON.stringify({ data: { values: sent.length > 1 ? [["H4"]] : [] } }), { status: 202 }); }) as unknown as typeof fetch;
  const settings = { uri: "neo4j+s://abc.databases.neo4j.io", user: "neo4j", password: "x", database: "abc" };
  const done = await syncFamily(settings, "CASE_1", [{ token: "H4", kin: "GRANDCHILD", alive: "ALIVE", parent: "H3" }], fake);
  assert.deepEqual(done, { people: 1, throughDeceased: ["H4"] });
  assert.equal(sent[0]!.url, "https://abc.databases.neo4j.io/db/abc/query/v2");
  await assert.rejects(syncFamily(settings, "CASE_1", [], (async () => new Response("", { status: 401 })) as typeof fetch), { code: "GRAPH_UNAVAILABLE" });
});

test("field answers add up, and a boundary dispute blocks the figures", () => {
  const found = summarise([{ village: "A", source: "FAMILY", familiesAsked: 10, familiesInDeadName: 6, stoppedBy: "COST", spentInr: 4000 }, { village: "a", source: "FAMILY", familiesAsked: 5, familiesInDeadName: 2, stoppedBy: "COST", spentInr: 6000 }]);
  assert.deepEqual([found.villages, found.familiesAsked, found.familiesInDeadName, found.stoppedBy.COST, found.medianSpentInr, found.medianSpentDays], [1, 15, 8, 2, 5000, null]);
  assert.equal(exceptions({ boundaryDispute: true }).find(row => row.code === "boundaryDispute")!.blocks, true);
});

// ---------- Hard cases, each modelled on a reported situation (sources in docs/HARD_CASES.md) ----------
const survey = (over: object = {}) => ({ rtcGross: extent(2), akarbandGross: extent(2), kharabAGuntas: 0, kharabBGuntas: 0, hissaDemarcated: true, multiOwner: false,
  soilClass: "DRY", irrigation: "RAINFED", roadAccess: "VILLAGE_TAR", ptclGrantFlag: false, col11EncumbranceInr: 0, col12CultivatorMismatch: false, parcel: land, ...over });
const facts = (over: object = {}) => ({ landRegistryType: "BHOOMI_RTC", agricultural: true, forgerySuspected: false, notarisedRelinquishment: false, willShareOverOneThird: false, deceasedUnmutated: false, ...over });
type Desk = Awaited<ReturnType<typeof desk>>;
const priced = async (d: Desk, land_: object = survey()) => {
  await d.ok(d.post("/spatial", land_));
  await d.ok(d.post("/price", { guidancePerAcreInr: 900_000, guidanceSource: "typed", sales: [1, 2, 3, 4, 5].map(n => ({ deedRef: "D-" + n, date: "2026-06-01", acres: 1, guntas: 0, priceInr: 900_000, related: false, village: "Demo", landClass: "DRY", source: "Synthetic deed" })) }));
  await d.ok(d.post("/price/approve", { guidancePerAcreInr: 900_000, salesReviewed: true }, "reviewer"));
};
const shown = async (d: Desk) => (await d.read("/upgrades")).result;
const record = (fields: object) => ({ docType: "RTC_PAHANI", sha256: "a".repeat(64), aadhaarMaskingConfirmed: true, ocrProvider: "TYPED_BY_STAFF", fields });
const reasons = async (d: Desk) => (await d.read("/readiness")).reasons as string[];
const subscribe = (d: Desk, parcel: object) => d.app.inject({ method: "POST", url: "/v1/public/watchlist", payload: { org: "org-a", ...parcel, phone: "9845000077", preferredLanguage: "kn", relationshipClaimed: "DAUGHTER", consent: true } });
const scenario = (name: string, run: (d: Desk) => Promise<void>) => test("hard case: " + name, async () => { const d = await desk(); try { await run(d); } finally { await d.app.close(); } });

scenario("invalid kharab area is rejected and legacy invalid records cannot produce a valuation", async d => {
  await priced(d);
  const invalid = survey({ kharabAGuntas: 81 });
  const rejected = await d.post("/spatial", invalid);
  assert.equal(rejected.statusCode, 422);
  assert.equal(rejected.json().error.code, "INVALID_KHARAB_AREA");
  assert.equal((await d.read("/upgrades")).reconciliation.invalidKharab, false);

  const caseId = d.path.split("/").at(-1)!;
  await d.store.transaction(async tx => {
    tx.put(orgPath("org-a") + "/cases/" + caseId + "/v2/spatial", { id: "spatial", ...invalid });
  });
  const legacy = await d.read("/upgrades");
  assert.equal(legacy.reconciliation.invalidKharab, true);
  assert.equal(legacy.valuationAbstention, "INVALID_KHARAB_AREA");
  assert.equal(legacy.result, null);
});

scenario("valuation abstains when sales are missing or scattered and blocks hide guidance values", async d => {
  await d.ok(d.post("/spatial", survey()));
  const save = async (sales: object[]) => {
    await d.ok(d.post("/price", { guidancePerAcreInr: 900_000, guidanceSource: "typed", sales }));
    await d.ok(d.post("/price/approve", { guidancePerAcreInr: 900_000 }, "reviewer"));
  };
  await save([]);
  let view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, "NO_COMPARABLES");
  assert.equal(view.result, null);
  const sale = (index: number) => ({ deedRef: "SALE-" + index, date: "2026-06-01", acres: 1, guntas: 0, priceInr: 1_000_000, related: false, village: "Demo", landClass: "DRY", source: "Synthetic deed" });
  await save([1, 2, 3, 4, 5].map(index => ({ deedRef: "OLD-" + index, date: "2026-06-01", acres: 1, guntas: 0, priceInr: 1_000_000, related: false })));
  view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, "NO_COMPARABLES", "previously stored sales lack provenance");
  assert.equal(view.evidence.excludedReasons.PROVENANCE_MISSING, 5);
  await save([1, 2, 3, 4].map(sale));
  view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, "THIN_COMPARABLES");
  assert.equal(view.result, null);
  await save([1, 2, 3, 4, 5].map(sale));
  view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, "SALES_REVIEW_REQUIRED");
  await d.ok(d.post("/price/approve", { guidancePerAcreInr: 900_000, salesReviewed: true }, "reviewer"));
  view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, null);
  assert.equal(view.result.confidenceBand, "LOW");
  assert.equal(view.result.confidenceScore, null);
  assert.equal(view.result.safeLoanCeilingInr, null);
  await save([1, 2, 3, 4, 5].map(index => ({ ...sale(index), ...(index === 1 ? { village: "Other" } : {}) })));
  view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, "THIN_COMPARABLES");
  assert.equal(view.evidence.excludedReasons.VILLAGE_UNMATCHED, 1);
  await save([1, 2, 3, 4, 5].map(index => ({ ...sale(index), ...(index === 1 ? { source: undefined } : {}) })));
  view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, "THIN_COMPARABLES");
  assert.equal(view.evidence.excludedReasons.PROVENANCE_MISSING, 1);
  await save([1, 2, 3, 4, 5].map(index => ({ ...sale(index), ...(index === 1 ? { landClass: "WET" } : {}) })));
  view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, "THIN_COMPARABLES");
  assert.equal(view.evidence.excludedReasons.LAND_CLASS_UNMATCHED, 1);
  await save([1, 4].map((amount, index) => ({ ...sale(index), priceInr: amount * 1_000_000 })));
  view = await d.read("/upgrades");
  assert.equal(view.valuationAbstention, "SCATTERED_COMPARABLES");
  assert.equal(view.result, null);
  await d.ok(d.post("/filing", { civilSuit: true }));
  view = await d.read("/upgrades");
  assert.equal(view.result.hardBlock, true);
  assert.equal(view.result.guidanceFloorInr, null);
  assert.equal(view.buyout, null);
});

scenario("an 'all is fine' from the same phone does not wipe a sister's objection", async d => {
  await d.call(d.ids.H2!, ["1", "2", "1", "1", "1"]);
  await d.call(d.ids.H2!, ["1", "1", "1", "1", "1"]);
  const sister = (await d.read("/persons")).items.find((row: { displayToken: string }) => row.displayToken === "H2");
  assert.equal(sister.contactStatus, "HEARD_DISPUTED");
});

scenario("one desk worker cannot declare a living heir dead", async d => {
  await d.ok(d.post("/family/add", { kin: "CHILD", sex: "F", alive: "DEATH_VERIFIED", language: "kn", minor: false, elderly: false, ownPhone: true }));
  await d.ok(d.post("/rules/run"));
  assert.ok((await d.read("/rules")).contactList.some((row: { token: string }) => row.token === "H4"), "a death typed at intake is only a report");
  const claim = { certificateVerified: true, triedOwnNumber: true, triedSpouse: true, triedChildren: true };
  const alive = async () => (await d.read("/persons")).items.find((row: { displayToken: string }) => row.displayToken === "H3").alive;
  await d.ok(d.post("/persons/" + d.ids.H3 + "/death-claim", claim));
  assert.equal(await alive(), "REPORTED_DECEASED");
  await d.ok(d.post("/persons/" + d.ids.H3 + "/death-claim", claim));
  assert.equal(await alive(), "REPORTED_DECEASED", "the same person cannot be their own second check");
  await d.ok(d.post("/persons/" + d.ids.H3 + "/death-claim", claim, "central"));
  assert.equal(await alive(), "DEATH_VERIFIED");
});

scenario("someone who answered the phone cannot then be recorded as dead", async d => {
  await d.call(d.ids.H2!, ["1", "1", "1", "1", "1"]);
  const claim = { certificateVerified: true, triedOwnNumber: true, triedSpouse: true, triedChildren: true };
  assert.equal((await d.post("/persons/" + d.ids.H2 + "/death-claim", claim)).statusCode, 422);
});

scenario("a minor's share stays blocked until a central reviewer records the court order", async d => {
  await d.ok(d.post("/family/add", { kin: "CHILD", sex: "M", alive: "ALIVE", language: "kn", minor: true, elderly: false, ownPhone: false }));
  await priced(d);
  assert.equal((await shown(d)).hardBlock, true);
  assert.equal((await d.post("/filing", { minorCourtOrder: true })).statusCode, 422);
  await d.ok(d.post("/filing", { minorCourtOrder: true }, "central"));
  assert.equal((await shown(d)).hardBlock, false);
});

scenario("granted land or a court stay read from the record blocks, even if the land form leaves it out", async d => {
  await priced(d);
  await d.ok(d.post("/documents", record({ col10: "PTCL_GRANT" })));
  assert.equal((await shown(d)).hardBlock, true);
  await d.ok(d.post("/filing", { ptclPermission: true }, "central"));
  assert.equal((await shown(d)).hardBlock, false);
  await d.ok(d.post("/documents", record({ col11CourtStay: true })));
  assert.equal((await shown(d)).hardBlock, true);
});

scenario("a desk worker cannot quietly remove a court case, a grant flag or a forgery flag", async d => {
  await d.ok(d.post("/filing", { civilSuit: true }));
  assert.equal((await d.post("/filing", { civilSuit: false })).statusCode, 422);
  await d.ok(d.post("/filing", { civilSuit: false }, "central"));
  await d.ok(d.post("/spatial", survey({ ptclGrantFlag: true })));
  assert.equal((await d.post("/spatial", survey())).statusCode, 422);
  await d.ok(d.post("/land-profile", facts({ forgerySuspected: true })));
  assert.equal((await d.post("/land-profile", facts())).statusCode, 422);
});

scenario("a suspected forged record shows no price and no loan figure", async d => {
  await priced(d);
  await d.ok(d.post("/land-profile", facts({ forgerySuspected: true })));
  assert.equal((await shown(d)).hardBlock, true);
});

scenario("changing the land after the second check takes the figures away", async d => {
  await priced(d);
  assert.ok(await shown(d));
  await d.ok(d.post("/spatial", survey({ rtcGross: extent(9), akarbandGross: extent(9) })));
  assert.equal(await shown(d), null);
  await d.ok(d.post("/price/approve", { guidancePerAcreInr: 900_000 }, "reviewer"));
  const changed = await d.read("/upgrades");
  assert.equal(changed.result, null);
  assert.equal(changed.valuationAbstention, "SALES_REVIEW_REQUIRED", "the old comparable review cannot apply to changed land");
});

scenario("one phone number given for two sisters is raised for review", async d => {
  await d.ok(d.post("/persons/" + d.ids.H3 + "/contacts", { kind: "MOBILE", value: "9845000002", source: "HEIR_SELF" }));
  assert.ok((await reasons(d)).includes("FLAG_OPEN:SHARED_NUMBER"));
});

scenario("a left-out daughter who subscribes after the file was opened still holds it", async d => {
  await d.ok(d.post("/spatial", survey({ parcel: land })));
  assert.equal((await subscribe(d, land)).statusCode, 200);
  assert.ok((await reasons(d)).includes("HOLD:WATCHLIST_HEIR_DETECTED"));
});

scenario("a watchlist alert that nobody looks at does not disappear", async d => {
  await subscribe(d, land);
  await d.ok(d.post("/spatial", survey({ parcel: land })));
  d.time.now = "2026-12-14T06:00:00.000Z";
  assert.ok((await reasons(d)).includes("HOLD:WATCHLIST_HEIR_DETECTED"));
});

scenario("the same land written another way cannot open a second file", async d => {
  assert.equal((await d.open(land, "hard-parcel-0001")).statusCode, 201);
  const again = await d.open({ ...land, village: " DEMO ", surveyNumber: "042", hissaNumber: "2a" }, "hard-parcel-0002");
  assert.equal(again.statusCode, 409, again.body);
});

scenario("a daughter and a second wife are all contacted, none dropped", async d => {
  await d.ok(d.post("/family/add", { kin: "SPOUSE", sex: "F", alive: "ALIVE", language: "kn", minor: false, elderly: true, ownPhone: false }));
  await d.ok(d.post("/family/add", { kin: "SPOUSE", sex: "F", alive: "ALIVE", language: "kn", minor: false, elderly: false, ownPhone: true }));
  await d.ok(d.post("/family/add", { kin: "CHILD", sex: "F", alive: "ALIVE", language: "kn", minor: false, elderly: false, ownPhone: true }));
  await d.ok(d.post("/rules/run"));
  assert.equal((await d.read("/rules")).contactList.length, 6);
});

scenario("attacks: self-approval, desk releasing its own hold, strangers, and personal data in notes", async d => {
  await d.ok(d.post("/spatial", survey()));
  await d.ok(d.post("/price", { guidancePerAcreInr: 900_000, guidanceSource: "typed", sales: [] }));
  assert.equal((await d.post("/price/approve", { guidancePerAcreInr: 900_000 })).statusCode, 403);
  assert.equal((await d.post("/price/approve", { guidancePerAcreInr: 9_000_000 }, "reviewer")).statusCode, 422);
  for (const url of ["/upgrades", "/money", "/persons"]) assert.equal((await d.app.inject({ url: root + "/cases/anything" + url })).statusCode, 401);
  assert.ok((await d.app.inject({ url: "/v1/orgs/other-org/field-notes", headers: { authorization: "Bearer " + tokenOf("operator") } })).statusCode >= 403);
  const note = await d.app.inject({ method: "POST", url: root + "/field-notes", headers: { authorization: "Bearer " + tokenOf("operator"), "idempotency-key": "hard-note-0001" },
    payload: { village: "Demo", source: "BANK_STAFF", bankAsks: "call Ramesh on 98450 00009, Aadhaar 2345 6789 0124" } });
  assert.equal(note.statusCode, 201, note.body);
  const summary = (await d.app.inject({ url: root + "/field-notes", headers: { authorization: "Bearer " + tokenOf("operator") } })).body;
  assert.doesNotMatch(summary, /98450\s?00009|2345\s?6789/);
});

scenario("opting an objecting sister out of calls does not erase her objection", async d => {
  await d.call(d.ids.H2!, ["1", "2", "1", "1", "1"]);
  await d.ok(d.post("/persons/" + d.ids.H2 + "/opt-out"));
  await priced(d);
  assert.equal((await shown(d)).hardBlock, true);
  assert.ok((await reasons(d)).some(code => code.includes("HEARD_DISPUTED")), String(await reasons(d)));
});

test("only real, recent, unrelated sales that agree move the figure", () => {
  const sale = (deedRef: string, priceInr: number, over: object = {}) => ({ deedRef, date: "2026-01-10", acres: 1, guntas: 0, priceInr, related: false, ...over });
  const good = saleEvidence([sale("D-1", 1_000_000), sale("D-2", 1_100_000), sale("D-3", 1_200_000), sale("d 1", 9_000_000), sale("D-4", 9_000_000, { related: true }),
    sale("D-5", 9_000_000, { date: "2019-01-01" }), sale("D-6", 9_000_000, { date: "2030-01-01" })], 1_000_000, "2026-12-13T00:00:00Z");
  assert.deepEqual([good.used, good.ignored, good.ratio, good.count, good.scattered], [3, 4, 1.1, 3, false]);
  const wild = saleEvidence([sale("D-1", 1_000_000), sale("D-2", 4_000_000)], 1_000_000, "2026-12-13T00:00:00Z");
  assert.deepEqual([wild.ratio, wild.count, wild.scattered], [null, 0, true]);
});

scenario("a bank's link shows no person, its answer lifts nothing, and it dies when stopped", async d => {
  await d.ok(d.post("/filing", { civilSuit: true }));
  await priced(d);
  const made = await d.ok(d.post("/guest-links", { role: "BANK" }));
  const url = "/v1/public/guest/" + made.id;
  const seen = await d.app.inject({ url });
  assert.equal(seen.statusCode, 200, seen.body);
  assert.doesNotMatch(seen.body, /9845000|"H[0-9]|id0000|personId|displayToken/);
  assert.equal(seen.json().figures.hardBlock, true);
  const answer = { answer: "GUEST_ACCEPTS", needs: ["motherDeed"], note: "call 98450 00009" };
  assert.equal((await d.app.inject({ method: "POST", url, payload: answer })).statusCode, 200);
  assert.equal((await shown(d)).hardBlock, true, "a reply never lifts a block");
  const list = await d.read("/guest-links");
  assert.equal(list.replies.length, 1);
  assert.doesNotMatch(list.replies[0].note, /98450/);
  for (let i = 0; i < 4; i++) await d.app.inject({ method: "POST", url, payload: answer });
  assert.equal((await d.app.inject({ method: "POST", url, payload: answer })).statusCode, 422);
  await d.ok(d.post("/guest-links/" + made.id + "/end"));
  assert.equal((await d.app.inject({ url })).statusCode, 404);
  assert.equal((await d.app.inject({ method: "POST", url, payload: answer })).statusCode, 404);
  assert.equal((await d.app.inject({ url: "/v1/public/guest/" + "0".repeat(32) })).statusCode, 404);
  const late = await d.ok(d.post("/guest-links", { role: "ADVOCATE" }));
  d.time.now = "2026-12-30T06:00:00.000Z";
  assert.equal((await d.app.inject({ url: "/v1/public/guest/" + late.id })).statusCode, 404, "expired");
});

scenario("professional links cannot write when their creator loses case access", async d => {
  const made = await d.ok(d.post("/guest-links", { role: "BANK" }));
  const url = "/v1/public/guest/" + made.id;
  const answer = { answer: "GUEST_ACCEPTS", needs: [], note: "" };
  const memberPath = orgPath("org-a") + "/members/operator";
  await d.store.transaction(async tx => {
    const member = await tx.get<Record<string, unknown>>(memberPath);
    tx.put(memberPath, { ...member, active: false });
  });
  assert.equal((await d.app.inject({ method: "POST", url, payload: answer })).statusCode, 404);
  assert.equal((await d.app.inject({ url })).statusCode, 404);
  await d.store.transaction(async tx => {
    const member = await tx.get<Record<string, unknown>>(memberPath);
    tx.put(memberPath, { ...member, active: true });
    const casePath = orgPath("org-a") + "/cases/" + d.path.split("/").at(-1);
    const record = await tx.get<Record<string, unknown>>(casePath);
    tx.put(casePath, { ...record, assigned: ["reviewer"] });
  });
  assert.equal((await d.app.inject({ method: "POST", url, payload: answer })).statusCode, 404);
  assert.equal((await d.app.inject({ url })).statusCode, 404);
  assert.equal((await d.store.list(orgPath("org-a") + "/cases/" + d.path.split("/").at(-1) + "/guestReplies", { limit: 10 })).length, 0);
});

scenario("an incomplete file shows a lender no rupee figure", async d => {
  await priced(d);
  const made = await d.ok(d.post("/guest-links", { role: "BANK" }));
  const seen = (await d.app.inject({ url: "/v1/public/guest/" + made.id })).json();
  assert.equal(seen.readiness, "INCOMPLETE");
  assert.deepEqual(seen.figures, { withheld: true });
  assert.equal(seen.sales, undefined);
  const pack = (await d.ok(d.post("/dossiers/bank-collateral"))).sealed.payload;
  assert.equal(pack.price, null);
});

scenario("government land blocks every figure", async d => {
  await d.ok(d.post("/filing", { gomala: true }));
  await priced(d);
  assert.equal((await shown(d)).hardBlock, true);
});

scenario("an heir who never answered keeps the file incomplete", async d => {
  await d.call(d.ids.H1!, ["1", "1", "1", "1", "1"]);
  assert.equal((await d.read("/readiness")).state, "INCOMPLETE");
  assert.ok((await reasons(d)).some(code => code.endsWith(":H3")));
});

test("every 'catches' claim about a real case has a test behind it", () => {
  const tests = readFileSync(new URL(import.meta.url), "utf8") + readFileSync(new URL("./v2.unit.test.ts", import.meta.url), "utf8");
  for (const [code, kind] of Object.entries(situations)) if (kind.verdict === "CATCHES") assert.ok("proof" in kind && tests.includes(kind.proof), code);
  assert.ok(realCases.length >= 66);
  assert.equal(new Set(realCases.map(item => item.happened)).size, realCases.length, "no case twice");
  // A case no app can solve must still tell the family where to go.
  for (const kind of Object.values(situations)) if (kind.verdict === "CANNOT") assert.ok(kind.doesEn.length > 60 && kind.doesKn.length > 30, kind.en);
  for (const item of realCases) assert.ok(item.url.startsWith("https://") && item.tags.every(tag => tag in situations), String(item.id));
  assert.deepEqual(situationsOf({ people: [{ alive: "ALIVE", contactStatus: "NOT_STARTED", minor: true }], reasons: ["FLAG_OPEN:SHARED_NUMBER"], exceptions: [], deadName: false, will: false, divided: true, loanWanted: false }),
    ["MINOR_SHARE", "ABSENT_HEIR", "IMPERSONATION"]);
  assert.ok(similarCases(["FALSE_DEATH"]).every(item => item.tags.includes("FALSE_DEATH")));
});

scenario("the case agent plans, asks, plans again, remembers, and changes nothing by itself", async d => {
  const before = await d.read("/readiness");
  await d.ok(d.post("/agent-work"));
  const first = (await d.read("/agent-work")).latest;
  assert.deepEqual(first.activity.map((row: { agent: string }) => row.agent), ["case_planner", first.steps[3].agent, "case_planner", first.steps[5].agent]);
  assert.ok(first.activity.every((row: { status: string; transport: string; elapsedMs: number }) =>
    row.status === "VALIDATED" && row.transport === "FIXTURE" && row.elapsedMs >= 0));
  assert.deepEqual(first.steps.map((step: { kind: string }) => step.kind), ["WORK_LOOKED", "WORK_SEARCHED", "WORK_PLANNED", "WORK_ASKED", "WORK_PLANNED", "WORK_ASKED"]);
  assert.notEqual(first.steps[3].agent, first.steps[5].agent, "the second round asks someone new");
  assert.ok(first.cases.length > 0 && first.next.length > 0);
  assert.doesNotMatch(JSON.stringify(first.steps.filter((step: { kind: string }) => step.kind === "WORK_ASKED").map((step: { codes: string[] }) => step.codes)), /:H\d|id0000/, "no person code or internal id on screen");
  assert.deepEqual((await d.read("/readiness")).reasons, before.reasons, "nothing on the file changed");
  assert.equal(d.telephony.calls.length, 0);
  await d.call(d.ids.H2!, ["1", "2", "1", "1", "1"]);
  await d.ok(d.post("/agent-work"));
  const second = await d.read("/agent-work");
  assert.equal(second.active, null);
  assert.equal(second.runs, 2);
  assert.ok(second.latest.steps.find((step: { kind: string }) => step.kind === "WORK_CHANGED").codes.includes("+HEIR_LEFT_OUT"));
  const today = await d.app.inject({ url: root + "/today", headers: { authorization: "Bearer " + tokenOf("operator") } });
  assert.equal(today.statusCode, 200, today.body);
  assert.ok(today.json().items[0].next.startsWith("STEP_"));
});

test("hectares become acres and guntas, a partition must fit, a dispute has a next step, and an appraiser only lowers", () => {
  assert.deepEqual(fromHectare(0, 40.4686), { acres: 1, guntas: 0, annas: 0 });
  assert.ok(Math.abs(toAcres(fromHectare(1, 0)) - 2.4711) < 0.002);
  const check = partitionCheck([{ token: "H1", guntas: 60, where: "" }, { token: "H2", guntas: 30, where: "" }], 80, [{ token: "H1", alive: true, minor: false }, { token: "H2", alive: true, minor: true }, { token: "H3", alive: true, minor: false }]);
  assert.deepEqual([check.over, check.leftGuntas, check.without, check.minors], [true, -10, ["H3"], ["H2"]]);
  assert.equal(disputeNext(undefined, { boundary: false, mediation: false }), "GO_TALK");
  assert.equal(disputeNext("DLSA", { boundary: true, mediation: false }), "GO_SURVEY");
  const figures = { hardBlock: false, distressLowInr: 700, realizableMidInr: 850, adjustedHighInr: 1000, netRealizableEquityInr: 850, safeLoanCeilingInr: 467, bankableLtv: 0.55 };
  assert.equal(capFigures(figures, 2000, 0).adjustedHighInr, 1000, "a higher figure changes nothing");
  assert.deepEqual([capFigures(figures, 500, 0).adjustedHighInr, capFigures(figures, 500, 0).safeLoanCeilingInr], [500, 234]);
});

test("the real voice reads only fixed screen sentences and pays for each once", async () => {
  let calls = 0;
  const voice = new Speak("key", (async () => { calls++; return new Response(JSON.stringify({ audios: [Buffer.from("RIFF").toString("base64")] })); }) as typeof fetch);
  await voice.audio("kn", "paperEc"); await voice.audio("kn", "paperEc");
  assert.equal(calls, 1);
  for (const [lang, name] of [["kn", "navCases"], ["kn", "__proto__"], ["kn", "paperNothing"], ["fr", "paperEc"]] as const) await assert.rejects(voice.audio(lang, name), { status: 404 });
  await assert.rejects(new Speak(undefined).audio("kn", "paperEc"), { status: 404 });
});

scenario("a partition cannot exceed the land, and its free text keeps no phone number", async d => {
  assert.equal((await d.post("/partition", { parts: [{ token: "H1", guntas: 10, where: "" }] })).statusCode, 422);
  await d.ok(d.post("/spatial", survey()));
  assert.equal((await d.post("/partition", { parts: [{ token: "H1", guntas: 81, where: "" }] })).statusCode, 422);
  assert.equal((await d.post("/partition", { parts: [{ token: "H9", guntas: 1, where: "" }] })).statusCode, 422);
  await d.ok(d.post("/partition", { parts: [{ token: "H1", guntas: 40, where: "east, call 98450 00001" }, { token: "H2", guntas: 40, where: "west" }] }));
  const view = await d.read("/upgrades");
  assert.deepEqual([view.partition.check.over, view.partition.check.without], [false, ["H3"]]);
  assert.doesNotMatch(JSON.stringify(view.partition), /98450/);
});

scenario("a dispute counts its days from the objection and never ends by itself", async d => {
  assert.equal((await d.read("/upgrades")).dispute, null);
  await d.call(d.ids.H2!, ["1", "3", "1", "1", "1"]);
  assert.equal((await d.read("/upgrades")).dispute.next, "GO_TALK");
  assert.equal((await d.post("/dispute", { step: "TALKING", date: "2099-01-01", note: "" })).statusCode, 422);
  await d.ok(d.post("/dispute", { step: "SETTLED", date: "2026-12-09", note: "agreed at home" }));
  const view = await d.read("/upgrades");
  assert.equal(view.dispute.next, "GO_RECORD_END");
  assert.equal(view.heirsStatus, "DISPUTED", "writing 'settled' does not remove the objection");
});

scenario("an appraiser's link shows no loan figure, only a reviewer can take the lower figure, and it cannot raise", async d => {
  await priced(d);
  const before = (await shown(d)).adjustedHighInr as number;
  const link = await d.ok(d.post("/guest-links", { role: "APPRAISER" }));
  const seen = (await d.app.inject({ url: "/v1/public/guest/" + link.id })).json();
  assert.equal(seen.figures, undefined);
  assert.doesNotMatch(JSON.stringify(seen), /safeLoan|9845000|"H[0-9]/);
  await d.app.inject({ method: "POST", url: "/v1/public/guest/" + link.id, payload: { answer: "GUEST_ACCEPTS", needs: [], note: "", highestInr: Math.round(before / 2) } });
  const reply = (await d.read("/guest-links")).replies[0];
  assert.equal((await shown(d)).adjustedHighInr, before, "a reply alone changes nothing");
  assert.equal((await d.post("/price/appraisal", { replyId: reply.id })).statusCode, 403);
  await d.ok(d.post("/price/appraisal", { replyId: reply.id }, "reviewer"));
  const after = await shown(d);
  assert.ok(after.capped && Math.abs(after.adjustedHighInr - before / 2) <= 1);
  await d.app.inject({ method: "POST", url: "/v1/public/guest/" + link.id, payload: { answer: "GUEST_ACCEPTS", needs: [], note: "", highestInr: 2_000_000_000 } });
  const higher = (await d.read("/guest-links")).replies.find((row: { highestInr: number }) => row.highestInr === 2_000_000_000);
  await d.ok(d.post("/price/appraisal", { replyId: higher.id }, "reviewer"));
  assert.ok((await shown(d)).adjustedHighInr <= before / 2 + 1);
});

scenario("a Maharashtra file shows no Karnataka bank route, stamp duty or plot-size rule", async d => {
  await d.ok(d.post("/land-profile", facts({ state: "MH" })));
  await priced(d, survey({ rtcGross: extent(0, 4), akarbandGross: extent(0, 4) }));
  const view = await d.read("/upgrades");
  assert.doesNotMatch(JSON.stringify([view.result, view.transferCost, view.buyout, view.exceptions]), /KACOMP|PTCL Sec|E-Saala|smallPlotConversion/);
  assert.equal(view.jurisdiction.recordName, "7/12 extract");
});

scenario("every case address refuses strangers, outsiders and unassigned staff", async d => {
  const spec = JSON.parse(readFileSync(new URL("../packages/contracts/openapi.json", import.meta.url), "utf8")) as { paths: Record<string, Record<string, { security?: unknown[] }>> };
  const real = (await d.read("/readiness"), d.path.split("/").at(-1)!);
  let swept = 0;
  for (const [path, methods] of Object.entries(spec.paths)) for (const [method, meta] of Object.entries(methods)) {
    if (!meta.security?.length) continue;
    const url = path.replace("{orgId}", "org-a").replace("{caseId}", real).replace("{version}", "v1").replace("{hash}", "a".repeat(64)).replace(/\{[A-Za-z]+\}/g, "id000001");
    const send = (authorization?: string) => d.app.inject({ method: method.toUpperCase() as "GET", url, ...(method === "get" ? {} : { payload: {} }),
      headers: { ...(authorization ? { authorization } : {}), "idempotency-key": "sweep-test-0001", "if-match": '"v1"' } });
    assert.equal((await send()).statusCode, 401, method + " " + path);
    if (!path.includes("{caseId}")) continue;
    const refused = await send("Bearer " + tokenOf("stranger"));
    assert.ok(refused.statusCode >= 400 && refused.statusCode < 500, method + " " + path + " " + refused.statusCode + " " + refused.body);
    swept++;
  }
  assert.ok(swept > 60, String(swept));
});

test("the public guard: a puzzle is solved once, floods are stopped, a proxy names the caller only online", () => {
  const guard = createGuard(), { challenge, zeros } = guard.puzzle();
  let n = 0;
  while (!createHash("sha256").update(challenge + ":" + n).digest("hex").startsWith(zeros)) n++;
  assert.throws(() => guard.proof(undefined), { code: "PUZZLE_REQUIRED" });
  assert.throws(() => guard.proof(challenge.slice(0, -1) + (challenge.endsWith("0") ? "1" : "0") + ":" + n), { code: "PUZZLE_REQUIRED" });
  guard.proof(challenge + ":" + n);
  assert.throws(() => guard.proof(challenge + ":" + n), { code: "PUZZLE_REQUIRED" }, "used twice");
  for (let i = 0; i < 3; i++) guard.limit("a", 3);
  assert.throws(() => guard.limit("a", 3), { status: 429 });
  guard.limit("b", 3);
  const request = { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" }, socket: { remoteAddress: "10.0.0.2" } } as never;
  assert.deepEqual([callerIp(request, true), callerIp(request, false)], ["1.2.3.4", "10.0.0.2"]);
});

scenario("a photo that is not a photo is refused, and public forms cannot write into other organisations", async d => {
  const fake = Buffer.from("<script>alert(1)</script>").toString("base64");
  assert.equal((await d.post("/documents/ocr", { base64: fake, mime: "image/png" })).statusCode, 415);
  assert.equal((await d.app.inject({ method: "POST", url: "/v1/public/feedback", payload: { org: "nobody", page: "learn", understood: "YES", who: "FAMILY" } })).statusCode, 404);
  assert.equal((await subscribe(d, land)).statusCode, 200);
});

// ---------- Thousands of random families, parcels and hostile requests ----------
const random = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = <T,>(next: () => number, values: readonly T[]) => values[Math.floor(next() * values.length)]!;
const whole = (next: () => number, max: number) => Math.floor(next() * (max + 1));

test("3000 random families: no living child is ever left off the contact list, and the proven dead are never called", () => {
  const next = random(7);
  for (let run = 0; run < 3000; run++) {
    const people: { id: string; displayToken: string; relationToDeceased: { kin: string; via?: string }; sexReported: string; alive: { state: string }; minor: boolean; guardianConflict: boolean }[] = [];
    for (let i = 0; i <= whole(next, 11); i++) {
      const parents = people.filter(person => person.relationToDeceased.kin === "CHILD");
      const via = parents.length && next() < 0.35 ? pick(next, parents) : undefined;
      people.push({ id: "p" + i, displayToken: "H" + (i + 1), relationToDeceased: { kin: via ? pick(next, ["CHILD", "SPOUSE"]) : pick(next, ["CHILD", "CHILD", "SPOUSE", "PARENT", "SIBLING"]), ...(via ? { via: via.id } : {}) },
        sexReported: pick(next, ["M", "F", "OTHER", "UNKNOWN"]), alive: { state: pick(next, ["ALIVE", "ALIVE", "REPORTED_DECEASED", "DEATH_VERIFIED", "UNKNOWN"]) }, minor: next() < 0.1, guardianConflict: false });
    }
    const religion = pick(next, ["HINDU", "MUSLIM", "CHRISTIAN", "JAIN", "SIKH", "UNKNOWN"]), sex = pick(next, ["M", "F", "UNKNOWN"]);
    const listed = new Set(succession(people as never, sex as never, { religion } as never).contactList.map(row => row.personId));
    for (const person of people) {
      if (person.alive.state === "DEATH_VERIFIED") assert.ok(!listed.has(person.id), "run " + run);
      else if (person.relationToDeceased.kin === "CHILD" && !person.relationToDeceased.via) assert.ok(listed.has(person.id), "run " + run + " " + person.displayToken + " " + religion + " " + sex);
    }
  }
});

test("5000 random parcels: no figure is negative or out of order, a defect never raises it, and a dispute shows none", () => {
  const next = random(11);
  for (let run = 0; run < 5000; run++) {
    const plot = (): PriceInput => ({ rtcGross: extent(whole(next, 30), whole(next, 39), whole(next, 15)), akarbandGross: extent(whole(next, 30), whole(next, 39)), kharabAGuntas: whole(next, 200), kharabBGuntas: whole(next, 200),
      hissaDemarcated: next() < 0.5, landClass: pick(next, ["DRY", "WET", "GARDEN"]), guidancePerAcreInr: 1 + whole(next, 50_000_000), localCompRatio: next() < 0.3 ? null : 0.1 + next() * 9, nComps: whole(next, 20),
      irrigation: pick(next, ["CANAL_PERENNIAL", "BOREWELL", "TANK", "RAINFED"]), roadAccess: pick(next, ["NH", "SH", "VILLAGE_TAR", "CART_TRACK", "LANDLOCKED"]), heirsStatus: pick(next, ["ALL_CONFIRMED", "UNREACHED", "DECEASED_UNMUTATED"]),
      ptclFlag: next() < 0.2, existingEncumbranceInr: whole(next, 90_000_000), col12CultivatorMismatch: next() < 0.2 });
    const input = plot(), result = priceReadiness(input);
    assert.ok(!result.hardBlock);
    assert.ok(result.distressLowInr! >= 0 && result.distressLowInr! <= result.realizableMidInr! && result.realizableMidInr! <= result.adjustedHighInr!, "order " + run);
    assert.ok(result.safeLoanCeilingInr >= 0 && result.safeLoanCeilingInr <= result.realizableMidInr!, "loan " + run);
    assert.ok(result.confidenceScore >= 15 && result.confidenceScore <= 95);
    for (const worse of [{ ptclFlag: true }, { col12CultivatorMismatch: true }, { heirsStatus: "UNREACHED" as const }, { hissaDemarcated: false }]) {
      if (input.heirsStatus === "UNREACHED" && "heirsStatus" in worse) continue;
      assert.ok(priceReadiness({ ...input, ...worse }).adjustedHighInr! <= result.adjustedHighInr! + 1, "defect raised the figure " + run);
    }
    const stopped = priceReadiness({ ...input, heirsStatus: "DISPUTED" });
    assert.deepEqual([stopped.distressLowInr, stopped.adjustedHighInr, stopped.safeLoanCeilingInr], [null, null, 0]);
    const capped = capFigures(result, whole(next, 10_000_000), input.existingEncumbranceInr);
    assert.ok(capped.adjustedHighInr! <= result.adjustedHighInr!, "an appraiser raised it " + run);
  }
});

scenario("hostile junk sent to every address never crashes the server", async d => {
  const spec = JSON.parse(readFileSync(new URL("../packages/contracts/openapi.json", import.meta.url), "utf8")) as { paths: Record<string, Record<string, unknown>> };
  const junk: unknown[] = [{}, [], "x", { org: "../../x", phone: "' OR 1=1 --", constructor: { prototype: 1 } }, { a: "<script>alert(1)</script>".repeat(200) }, { people: Array(500).fill(null) }, { base64: "%%%", mime: "text/html" }];
  const real = d.path.split("/").at(-1)!;
  let sent = 0;
  for (const [path, methods] of Object.entries(spec.paths)) for (const method of Object.keys(methods)) {
    const url = path.replace("{orgId}", "org-a").replace("{caseId}", real).replace("{hash}", "a".repeat(64)).replace(/\{[A-Za-z]+\}/g, "%27%22..%2f");
    for (const payload of method === "get" ? [undefined] : junk) {
      const answer = await d.app.inject({ method: method.toUpperCase() as "POST", url, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }),
        headers: { "content-type": "application/json", authorization: "Bearer " + tokenOf("operator"), "idempotency-key": "junk-test-" + String(++sent).padStart(5, "0"), "if-match": '"v1"' } });
      assert.ok(answer.statusCode < 500 || answer.statusCode === 503, method + " " + path + " " + answer.statusCode + " " + String(JSON.stringify(payload)).slice(0, 80));
    }
  }
  assert.ok(sent > 300, String(sent));
});

// ---------- A yes has to be proven; a no never does ----------
type Row = { displayToken: string; contactStatus: string };
const statusOf = async (d: Awaited<ReturnType<typeof desk>>, token: string) => ((await d.read("/persons")).items as Row[]).find(row => row.displayToken === token)!.contactStatus;

scenario("pressing 1 all the way through confirms nothing, and someone is sent to explain", async d => {
  const prompts = await d.call(d.ids.H2!, ["1", "1", "1", "1", "1", "1", "1", "1"], false);
  assert.match(prompts[3]!, /^CHECK_PRESS_[2-7]$/);
  assert.equal(prompts[4], prompts[3], "one more chance, same question");
  assert.equal(prompts[5], "NOT_CONFIRMED_GOODBYE");
  assert.equal(await statusOf(d, "H2"), "HEARD_NOT_CONFIRMED");
  assert.equal((await d.read("/persons/" + d.ids.H2 + "/statements")).items.length, 0, "no statement says they agreed");
  assert.notEqual((await d.read("/upgrades")).result?.state, "COMPLETE");
});

scenario("a second try at the check counts, and the right key is never 1", async d => {
  const first = await d.call(d.ids.H2!, ["1", "1", "1", "1", "9"], false);
  const key = first[3]!.slice(-1);
  assert.ok("234567".includes(key));
  assert.equal(first[4], first[3]);
  assert.notEqual(await statusOf(d, "H2"), "HEARD_CONFIRMED", "nothing counts while the question is open");
  await d.call(d.ids.H3!, ["1", "1", "1", "1"]);
  assert.equal(await statusOf(d, "H3"), "HEARD_CONFIRMED");
});

scenario("an objection is never made to pass a test", async d => {
  const prompts = await d.call(d.ids.H2!, ["1", "3", "1", "1"], false);
  assert.ok(!prompts.some(prompt => prompt.startsWith("CHECK_")));
  assert.equal(await statusOf(d, "H2"), "OBJECTION_PENDING");
});

test("4000 random heirs: unless the answer is finished, there is always a next step", () => {
  const next = random(23);
  for (let run = 0; run < 4000; run++) {
    const status = pick(next, contactStatuses);
    const attempts = Array.from({ length: whole(next, 7) }, (_, index) => ({ id: "a" + index, personId: "p", preConsent: true, costPaise: 0,
      channel: pick(next, ["SMS_HEADSUP", "PUSH_CALL", "LETTER", "IN_PERSON", "CALLBACK"] as const), outcome: pick(next, ["QUEUED", "NO_ANSWER", "BUSY", "NOT_UNDERSTOOD", "VISIT_NOT_FOUND"] as const),
      scheduledAt: new Date(Date.UTC(2026, 11, 1 + whole(next, 20))).toISOString() }));
    const person = { id: "p", contactStatus: status, protected: next() < .3, alive: { state: pick(next, ["ALIVE", "UNKNOWN", "REPORTED_DECEASED"] as const) }, dnc: next() < .2,
      channelPlan: next() < .3 ? "IN_PERSON_DAY0" : "STANDARD", ...(next() < .3 ? { heardAt: "2026-12-02T00:00:00.000Z" } : {}),
      ...(next() < .85 ? { ladder: { startedAt: "2026-12-01T06:00:00.000Z", spentPaise: whole(next, 200_000), ...(next() < .2 ? { handedOffAt: "2026-12-05T00:00:00.000Z" } : {}) } } : {}) };
    const step = nextStep({ person: person as never, attempts: attempts as never, hasNumber: next() < .6, consented: next() < .3, now: "2026-12-13T06:00:00.000Z" });
    assert.equal(step === null, status === "HEARD_CONFIRMED", "run " + run + " " + status + " " + JSON.stringify(step));
  }
});

// ---------- The other team: every way we found to cheat, kept as a test ----------
const seal = async (d: Desk) => (await d.ok(d.post("/dossiers/vao-pouthi"))).sealed.hash as string;
const today = async (d: Desk, hash: string) => (await d.app.inject({ method: "GET", url: "/v1/public/verify/" + hash })).json().liveStatus as string;

scenario("attack: force a yes out of her, and later she takes it back on the same phone", async d => {
  await d.call(d.ids.H2!, ["1", "1", "1", "1", "1"]);
  assert.equal(await statusOf(d, "H2"), "HEARD_CONFIRMED");
  const again = await d.call(d.ids.H2!, ["1", "3"]);
  assert.equal(again[0], "STATUS_BACK");
  assert.equal(await statusOf(d, "H2"), "OBJECTION_PENDING", "a yes can always be taken back");
});

scenario("attack: show the office a certificate while sisters have never answered", async d => {
  const hash = await seal(d);
  assert.equal(await today(d, hash), "NOT_EVERYONE_HEARD");
});

scenario("attack: seal first, then slip another heir in and keep showing the old certificate", async d => {
  for (const token of ["H1", "H2", "H3"]) await d.call(d.ids[token]!, ["1", "1", "1", "1", "1"]);
  const hash = await seal(d);
  assert.equal(await today(d, hash), "OPEN_POINTS", "a phone yes alone does not make a paper safe to rely on");
  await d.ok(d.post("/family/add", { kin: "CHILD", sex: "F", alive: "ALIVE", language: "kn", minor: false, ownPhone: true, elderly: false }));
  assert.equal(await today(d, hash), "CHANGED_SINCE_SEALED");
  assert.notEqual((await d.read("/upgrades")).result?.state, "COMPLETE", "the new heir is not ignored");
});

scenario("attack: whoever holds the phones presses every right key, and the file still is not complete", async d => {
  for (const token of ["H1", "H2", "H3"]) await d.call(d.ids[token]!, ["1", "1", "1", "1", "1"]);
  const found = await d.read("/readiness");
  assert.equal(found.state, "INCOMPLETE");
  assert.ok(found.reasons.includes("IDENTITY_NOT_PROVEN:H2"), "a phone alone proves nothing about who spoke");
});

test("attack: the applicant says he is the only child, and nobody else is asked", () => {
  const only = { id: "a", displayToken: "H1", isApplicant: true, contactStatus: "HEARD_CONFIRMED", heardAt: "2026-12-09T06:00:00.000Z", identityTier: "TIER_B_IN_PERSON", alive: { state: "ALIVE" }, sexReported: "M", minor: false };
  const input = { people: [only], rules: { contactList: [{ personId: "a" }], openQuestions: [], routing: [] }, flags: [], freezes: [], confirmedAt: {} };
  assert.deepEqual(readiness(input as never), { state: "INCOMPLETE", reasons: ["ONLY_APPLICANTS_WORD"] });
  assert.equal(readiness({ ...input, listProven: true } as never).state, "COMPLETE", "an official family tree with the same number of people settles it");
});

// ---------- What ten hostile experts found, kept as tests ----------
scenario("experts: the silent key stops a file reading as complete, even after an earlier yes", async d => {
  await d.call(d.ids.H2!, ["1", "1", "1", "1", "1"]);
  await d.call(d.ids.H2!, ["*"]);
  assert.ok((await d.read("/readiness")).reasons.includes("HEIR_PENDING_PRIVATE_CONFIRMATION:H2"));
});

scenario("experts: one desk operator cannot silence an heir who said yes", async d => {
  await d.call(d.ids.H2!, ["1", "1", "1", "1", "1"]);
  assert.equal((await d.post("/persons/" + d.ids.H2 + "/opt-out")).json().error.code, "CENTRAL_REVIEW_REQUIRED");
  assert.equal(await statusOf(d, "H2"), "HEARD_CONFIRMED");
});

scenario("experts: she is told how many are on the list before being asked who is missing, and an objection says it is not filed", async d => {
  const made = await d.ok(d.post("/persons/" + d.ids.H2 + "/simulate-call"));
  const press = async (digits: string) => (await d.app.inject({ method: "POST", url: d.path + "/simulate-step", payload: { attemptToken: made.attemptToken, digits }, headers: { authorization: "Bearer " + tokenOf("operator") } })).json();
  assert.deepEqual((await press("1")).family, { sons: 1, daughters: 2, spouses: 0, others: 0 });
  await press("3"); await press("1"); await press("1");
  assert.equal((await press("1")).prompt, "OBJECTION_NOT_FILED");
});

test("experts: the planner may reorder its steps but not drop one", () => {
  const input = { allowedSteps: ["STEP_HEIRS", "STEP_OFFICE"] }, plan = (...codes: string[]) => ({ orderedSteps: codes.map(code => ({ code })) });
  assert.equal(offPlan(plan("STEP_OFFICE", "STEP_HEIRS"), input), false);
  assert.equal(offPlan(plan("STEP_OFFICE"), input), true);
  assert.equal(offPlan(plan("STEP_OFFICE", "STEP_HEIRS", "STEP_OFFICE"), input), true);
});

test("experts: a childless woman's brother is asked even when her husband is alive", () => {
  const who = (id: string, kin: string, sex: string) => ({ id, displayToken: id, relationToDeceased: { kin }, sexReported: sex, alive: { state: "ALIVE" }, minor: false, guardianConflict: false });
  const result = succession([who("h", "SPOUSE", "M"), who("b", "SIBLING", "M")] as never, "F" as never, { religion: "HINDU" } as never);
  assert.deepEqual(result.contactList.map(row => row.personId).sort(), ["b", "h"]);
  assert.ok(result.routing.includes("S15_SOURCE_OF_PROPERTY_REVIEW"));
});

// ---------- Missing-heir reader: what is said, against who is listed ----------
// The dead owner's listed children: one son (H1) and two daughters (H2, H3), all living. H2 is speaking.
const listedFamily = [["H1", "M"], ["H2", "F"], ["H3", "F"]].map(([token, sex]) => ({ token: token!, kin: "CHILD", via: false, sex: sex!, alive: "ALIVE" }));
const extra = (text: string) => compare(findMentions(text), listedFamily, "H2").missing.map(row => row.relation + " " + row.sex + (row.alive === "DEAD" ? " DEAD" : ""));

test("missing-heir reader: people who are not on the list are named, people who are listed are not", () => {
  const cases: [string, string[]][] = [
    ["My late sister's son lives in Pune.", ["CHILD F DEAD", "GRANDCHILD M"]],
    ["My father had a second wife in the next village.", ["SPOUSE F"]],
    ["There is another daughter who left long ago.", ["CHILD F"]],
    ["My mother is alive and lives with us.", ["SPOUSE F"]],
    ["He adopted a boy; his step son farms the land.", ["OTHER M"]],
    ["My two brothers will sign.", ["CHILD M"]],
    ["ನನ್ನ ತೀರಿಹೋದ ಅಣ್ಣ ಇದ್ದರು.", ["CHILD M DEAD"]],
    ["ಅವರಿಗೆ ಇನ್ನೊಬ್ಬ ಮಗಳು ಇದ್ದಾಳೆ.", ["CHILD F"]],
    ["My brother and my sister agree with the list.", []],
    ["My wife makes the tea and the person in the office was helpful.", []],
    ["The season was good and the reason is the rain.", []],
  ];
  for (const [text, expected] of cases) assert.deepEqual(extra(text).sort(), expected.sort(), text);
});

test("missing-heir reader: a quote that was never said is refused, and the model cannot cancel a doubt", () => {
  assert.equal(quoted("My brother agrees.", "there is a second wife"), false);
  assert.equal(quoted("My  brother\nagrees.", "my brother agrees"), true);
  const rules = findMentions("There is another daughter.");
  assert.equal(merge([], rules).length, 1);
  assert.equal(merge(rules, rules).length, 1);
});

scenario("missing-heir reader: a doubt holds the file until two senior people close it, and saying it twice adds nothing", async d => {
  const said = { statement: "My late sister's son lives in Pune.", speakerToken: "H2" };
  const first = await d.ok(d.post("/missing-heirs", said));
  assert.deepEqual([first.status, first.count, first.readBy], ["POSSIBLE_MISSING_HEIR", 2, "RULES_ONLY"]);
  assert.ok((await d.read("/readiness")).reasons.includes("FLAG_OPEN:POSSIBLE_MISSING_HEIR"));
  await d.ok(d.post("/missing-heirs", said));
  const found = (await d.read("/missing-heirs")).items as { quote: string; open: boolean }[];
  assert.equal(found.length, 2);
  assert.ok(found.every(row => row.open && row.quote === said.statement));
});

scenario("missing-heir reader: phone numbers are blanked before anything is read or kept", async d => {
  await d.ok(d.post("/missing-heirs", { statement: "Another daughter, her number is 9845012345.", speakerToken: "H2" }));
  assert.doesNotMatch(JSON.stringify(await d.read("/missing-heirs")), /9845012345/);
});

test("missing-heir reader: what the model finds is never cancelled by someone already listed", () => {
  const said = [{ quote: "daughter", relation: "CHILD" as const, sex: "F" as const, alive: "UNKNOWN" as const }];
  assert.equal(read("There is another daughter who left long ago.", said, listedFamily, "H2").missing.length, 1);
  const boy = [{ quote: "The boy from my father's first marriage", relation: "CHILD" as const, sex: "M" as const, alive: "ALIVE" as const }];
  assert.equal(read("The boy from my father's first marriage still comes at harvest.", boy, listedFamily, "H2").missing.length, 1);
  assert.equal(read("My brother agrees.", [{ quote: "a second wife", relation: "SPOUSE", sex: "F", alive: "ALIVE" }], listedFamily, "H2").rejected, 1);
});

// ---------- Second round of hostile experts ----------
scenario("experts 2: a number two heirs share never replays one heir's answers to whoever calls back", async d => {
  await d.call(d.ids.H2!, ["1", "1", "1", "1", "1"]);
  await d.ok(d.post("/persons/" + d.ids.H3 + "/contacts", { kind: "MOBILE", value: "9845000002", source: "HEIR_SELF" }));
  const headers = { "x-lira-webhook-token": config.webhookToken };
  const rang = await d.app.inject({ method: "POST", url: "/v1/telephony/fake/inbound", headers, payload: { org: "org-a", from: "9845000002", kind: "MISSED_CALL" } });
  assert.equal(rang.statusCode, 200, rang.body);
  d.time.now = "2026-12-09T06:30:00.000Z";
  for (const task of await d.tasks.take(d.time.now)) await d.app.inject({ method: "POST", url: "/v1/internal/tasks", headers, payload: task });
  const rung = d.telephony.calls.slice(-2);
  assert.equal(rung.length, 2, "the number is rung back for both heirs on it");
  const prompts = [];
  for (const made of rung) prompts.push((await d.app.inject({ method: "POST", url: "/v1/telephony/fake/gather", headers, payload: { attemptToken: made.attemptToken, digits: "1" } })).json().prompt);
  assert.ok(!prompts.includes("STATUS_BACK"), prompts.join(","));
  assert.ok(prompts.includes("LATER_GOODBYE"), prompts.join(","));
});

test("experts 2: a childless widow's husband's family is listed, and a dead brother's children when nobody nearer is left", () => {
  const who = (id: string, kin: string, sex: string, alive = "ALIVE", via?: string) => ({ id, displayToken: id, relationToDeceased: { kin, ...(via ? { via } : {}) }, sexReported: sex, alive: { state: alive }, minor: false, guardianConflict: false });
  const ids = (people: unknown[], sex: string) => succession(people as never, sex as never, { religion: "HINDU" } as never).contactList.map(row => row.personId).sort();
  assert.ok(ids([who("h", "SPOUSE", "M", "DEATH_VERIFIED"), who("hb", "SIBLING", "M", "ALIVE", "h")], "F").includes("hb"));
  assert.ok(ids([who("b", "SIBLING", "M", "DEATH_VERIFIED"), who("n", "CHILD", "M", "ALIVE", "b")], "M").includes("n"));
});

test("experts 2: a provider's failure is not the heir's turn used up", () => {
  const call = (outcome: string) => ({ channel: "PUSH_CALL", outcome }) as never;
  assert.equal(callsUsed([call("FAILED"), call("FAILED")]), 0);
  assert.equal(callsUsed([call("NO_ANSWER"), call("FAILED")]), 1);
  assert.equal(callsUsed([call("FAILED"), call("FAILED"), call("FAILED")]), 1);
});

test("experts 2: signed log heads still verify after a restart", async () => {
  const before = new LocalLogSigner("a-desk-secret-of-enough-length-0001"), after = new LocalLogSigner("a-desk-secret-of-enough-length-0001");
  assert.equal(before.publicKeyPem(), after.publicKeyPem());
  assert.ok(verify("sha256", Buffer.from("head"), after.publicKeyPem(), Buffer.from(await before.sign("head"), "base64")));
});

test("field discovery aggregates office visits, lost wages and institution types without inventing observations", () => {
  const out = summarise([
    { village: "A", source: "BANK_STAFF", institution: "PUBLIC_BANK", officeVisits: 2, lostWagesInr: 100 },
    { village: "B", source: "BANK_STAFF", institution: "COOPERATIVE_BANK", officeVisits: 4, lostWagesInr: 300 },
    { village: "B", source: "FAMILY" },
  ]);
  assert.equal(out.medianOfficeVisits, 3);
  assert.equal(out.medianLostWagesInr, 200);
  assert.deepEqual(out.institution, { PUBLIC_BANK: 1, COOPERATIVE_BANK: 1 });
  assert.equal(summarise([]).medianOfficeVisits, null);
});
