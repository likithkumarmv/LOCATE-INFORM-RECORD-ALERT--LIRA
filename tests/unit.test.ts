import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { loadConfig } from "../apps/api/config.js";
import { boundedCrop } from "../frontend/src/crop.js";
import { stateWorkflow } from "../packages/domain/v2/states.js";
import { encryptDraft, decryptDraft } from "../frontend/src/offline-envelope.js";
import { LyzrFixtureModel } from "../apps/api/lyzr.js";
import { fixtureSource } from "../fixtures/corpus.js";
import { Cursor, digest } from "../apps/api/integrity.js";
import { syntheticCorpus } from "../fixtures/corpus.js";
import type { CaseRecord, Comparable, Material, Source } from "../packages/contracts/model.js";
import { packetProjection } from "../packages/domain/explain.js";
import { parseArea } from "../packages/domain/exact.js";
import { checkPointer, findings, reviewFact, checklist, questionFor } from "../packages/domain/policy.js";
import { evaluate } from "../packages/domain/valuation.js";
import { ChromiumPrinter } from "../packages/reporting/print.js";
import { demoHelp, fixturePack } from "../packs/karnataka.js";
import { words } from "../packs/karnataka.js";
import { borrowFirstStep } from "../packages/domain/borrow.js";
import { assertPriceWording, bannedPriceWords, priceGate } from "../packages/domain/invariants.js";
import { landTypeOf } from "../packages/domain/landType.js";
import { sellChecks } from "../packages/domain/sellChecks.js";

const now = "2026-12-09T10:00:00.000Z";
const pack = fixturePack("2026-12-01", "2027-12-01");
const source = (id: string, kind: Source["kind"]): Source => ({ id, kind, pages: 1, issuer: "Fictional", reference: id, version: "1",
  issuedOn: "2026-12-01", dateText: "1 Dec 2026", observedAt: now, checkedAt: now, assurance: "FIXTURE_ONLY", custody: "STRUCTURED_ONLY" });
const valueMaterial = (rates: number[]): Material => {
  const sources = [source("rtc", "RTC"), source("registry", "SALE_COMPARABLE")];
  const comparables: Comparable[] = rates.map((rate, index) => ({
    id: "c" + index, sourceId: "registry", locality: pack.locality, landType: "AGRICULTURAL", transactionRef: "t" + index,
    group: "group" + index % 2, completedOn: "2026-12-01", considerationPaise: String(rate * 100),
    extent: "1 acre", saleKind: "COMPLETED", related: false, state: "INCLUDED", reason: "CHECKED", reviewedBy: "reviewer",
  }));
  const facts = (["PARCEL", "EXTENT"] as const).map((fieldCode, index) => reviewFact({
    fieldCode, original: index ? "೧ ಎಕರೆ ೨೦ ಗುಂಟೆ" : "42/2", pointer: { sourceId: "rtc", pageIndex: 0, field: fieldCode }, state: "CONFIRMED_FROM_SOURCE",
  }, "reviewer", "f" + index, now));
  return { input: { goal: "borrow", locale: "kn", locality: pack.locality, purpose: "ADVICE", consentVersion: "test" },
    sources, facts, comparables, packVersion: pack.version, valuationId: null };
};

test("T02/T04 exact units, suffix, unresolved unit and pointer validation", () => {
  assert.equal(parseArea("೧ ಎಕರೆ ೨೦ ಗುಂಟೆ")?.encode(), "3/2");
  assert.equal(parseArea("43560 sq ft")?.encode(), "1/1");
  assert.equal(parseArea("1 acre 40 guntas"), undefined);
  const material = valueMaterial([]);
  const amended = reviewFact({ fieldCode: "PARCEL", original: " 42/2A ", pointer: { sourceId: "mutation", pageIndex: 0, field: "field" },
    state: "CONFIRMED_FROM_SOURCE" }, "reviewer", "f3", now);
  const invalid = reviewFact({ fieldCode: "EXTENT", original: "12 units", pointer: { sourceId: "mutation", pageIndex: 0, field: "field" },
    state: "CONFIRMED_FROM_SOURCE" }, "reviewer", "f4", now);
  material.facts.push(amended, invalid);
  assert.deepEqual(findings(material).map(item => item.reason), ["PARCEL_MISMATCH", "EXTENT_UNRESOLVED"]);
  assert.deepEqual(findings(material)[0]?.sources.map(row => row.original), ["42/2", " 42/2A "]);
  assert(!checkPointer({ ...amended, pointer: { ...amended.pointer, bounds: [0.9, 0.9, 0.2, 0.2] } }, source("mutation", "MUTATION")));
});

test("Day 3 applicant packet retains visible evidence and omits readings tied to restricted sources", () => {
  const material = valueMaterial([]);
  material.input.goal = "inherit";
  material.sources.push(source("mutation", "MUTATION"), source("notice", "NOTICE"));
  const reading = (sourceId: string, original: string) => reviewFact({ fieldCode: "PARCEL", original,
    pointer: { sourceId, pageIndex: 0, field: "survey-number" }, state: "CONFIRMED_FROM_SOURCE",
  }, "reviewer", "fact-" + sourceId, now);
  material.facts.push(reading("mutation", "42/2A"), reading("notice", "991/275"));
  const record: CaseRecord = { id: "record-proof", assigned: ["operator", "reviewer"], stage: "SPECIALIST_ROUTE",
    version: 4, revision: 3, material, createdAt: now, updatedAt: now, legalHold: false };
  const applicant = packetProjection(record, pack, demoHelp, now, "APPLICANT_PRINT", undefined, true);
  const staff = packetProjection(record, pack, demoHelp, now, "STAFF_REVIEW", undefined, true);
  assert.deepEqual(applicant.findings[0]?.sources.map(row => row.original), ["42/2", "42/2A"]);
  assert.deepEqual(staff.findings[0]?.sources.map(row => row.original), ["42/2", "42/2A", "991/275"]);
  assert(!JSON.stringify(applicant).includes("991/275"));
  assert.equal(applicant.nextStep.code, "PARCEL_MISMATCH");
  assert.equal(applicant.nextStep.desk, "SURVEY");
  assert.equal(applicant.approvedOffice, null);
});

test("T15/B07 golden V01–V04, exact percentiles and distinct abstentions", () => {
  const input = valueMaterial([980000, 1000000, 1040000, 1080000, 1120000]);
  const V = (value: Material) => evaluate(value, pack, 1, "id", now, true, true);
  const golden = V(input);
  assert(golden.status === "RANGE");
  assert.deepEqual([golden.minPaise, golden.maxPaise, golden.confidence, golden.count], ["147000000", "168000000", "LOW", 5]);
  assert.deepEqual(V(structuredClone(input)), golden);
  const check = (item: ValuationReasonExample, material: Material) => {
    const value = V(material);
    assert(value.status === "ABSTAINED");
    assert.equal(value.reason, item);
    assert(!("minPaise" in value || "maxPaise" in value || "confidence" in value));
  };
  type ValuationReasonExample = "THIN_SAMPLE" | "SUBJECT_CONFLICT" | "DISPERSION" | "INVALID_EVIDENCE";
  check("THIN_SAMPLE", valueMaterial([1, 2, 3]));
  const conflict = structuredClone(input);
  const fact = conflict.facts[0]!;
  conflict.facts.push({ ...fact, id: "blocked", original: "42/2A", value: { type: "PARCEL", canonical: "42/2A" } });
  check("SUBJECT_CONFLICT", conflict);
  check("DISPERSION", valueMaterial([980000, 1000000, 1040000, 1080000, 1900000]));
  const invalid = structuredClone(input);
  invalid.comparables[0]!.extent = "1 unknown";
  check("INVALID_EVIDENCE", invalid);
  const decile = V(valueMaterial(Array.from({ length: 10 }, (_, index) => 1_000_000 + 10_000 * index)));
  assert(decile.status === "RANGE");
  assert.deepEqual([decile.method, decile.minPaise, decile.maxPaise], ["P10_P90", "151350000", "162150000"]);
  const gated = evaluate(input, pack, 1, "id", now, true, false);
  assert(gated.status === "ABSTAINED" && gated.reason === "LIVE_NUMERIC_GATE");
});

test("T71/T72/T73 price range: abstains on unreached heir or dispute, CV, guidance comparison, banned words", () => {
  const input = valueMaterial([980000, 1000000, 1040000, 1080000, 1120000]);
  const range = evaluate(input, pack, 1, "id", now, true, true, undefined, "150000000");
  assert(range.status === "RANGE");
  assert.equal(range.label, "INDICATIVE_REGISTERED_PRICE_RANGE");
  assert.equal(range.cvBasisPoints, 491, "sd 51,225 on a mean of 1,044,000");
  assert.equal(range.likelyBelowMarket, true, "range midpoint within ±10% of the guidance value");
  const far = evaluate(input, pack, 1, "id", now, true, true, undefined, "100000000");
  assert(far.status === "RANGE" && far.likelyBelowMarket === false);
  for (const gate of ["HEIR_UNREACHED", "DISPUTE_OPEN"] as const) {
    const held = evaluate(input, pack, 1, "id", now, true, true, gate);
    assert(held.status === "ABSTAINED" && held.reason === gate && !("minPaise" in held));
  }
  const person = (id: string, contactStatus: string, heardAt?: string) => ({ id, contactStatus, heardAt }) as Parameters<typeof priceGate>[0][number];
  assert.equal(priceGate([person("a", "HEARD_CONFIRMED", "t"), person("b", "IN_PROGRESS")], new Set(["a", "b"])), "HEIR_UNREACHED");
  assert.equal(priceGate([person("a", "HEARD_DISPUTED", "t"), person("b", "IN_PROGRESS")], new Set(["a", "b"])), "DISPUTE_OPEN");
  assert.equal(priceGate([person("a", "HEARD_CONFIRMED", "t")], new Set(["a"])), undefined);
  for (const locale of ["en", "kn"] as const) assert.doesNotMatch([words[locale].value, words[locale].noValue, words[locale].guidance].join(" "), bannedPriceWords);
  assert.throws(() => assertPriceWording("Market value estimate"), /V13/);
});

test("T69/T70 borrow asks the loan amount first; sell checks never say ready with a red flag", () => {
  assert.equal(borrowFirstStep({ goal: "borrow" }).step, "ASK_LOAN_AMOUNT");
  assert.deepEqual(borrowFirstStep({ goal: "borrow", loanAmountPaise: "20000000", loanPurpose: "AGRICULTURE" }), { step: "COLLATERAL_FREE_FARM_LOAN", skipPacket: true });
  assert.deepEqual(borrowFirstStep({ goal: "borrow", loanAmountPaise: "20000001", loanPurpose: "AGRICULTURE" }), { step: "LAND_PACKET", skipPacket: false });
  assert.equal(borrowFirstStep({ goal: "borrow", loanAmountPaise: "100", loanPurpose: "OTHER" }).step, "LAND_PACKET");
  assert.equal(landTypeOf("Darkhast grant land, Sy No 42"), "GRANT");
  assert.equal(landTypeOf("ಪಿಟಿಸಿಎಲ್ ಜಮೀನು"), "PTCL");
  assert.equal(landTypeOf("Sy No 42"), "UNKNOWN");
  const clear = { landType: "PRIVATE" as const, ceilingExcess: "NO" as const, s80Restricted: "NO" as const, preferentialRight: "NO" as const, minorHasShare: "NO" as const, rccmsCasePending: "NO" as const };
  assert.equal(sellChecks(clear).label, "NO_RED_FLAG_FOUND");
  assert.deepEqual(sellChecks({ ...clear, landType: "GRANT", minorHasShare: "YES" }).red, ["LAND_TYPE", "MINOR_SHARE"]);
  assert.equal(sellChecks({ ...clear, rccmsCasePending: "UNKNOWN" }).label, "NOT_READY_CHECK_PENDING");
  assert.doesNotMatch(JSON.stringify(sellChecks(clear)), /READY_TO_SELL/);
});

test("T01/T05/T12 30 fixtures, no-phone scenarios and questions-only stale pack", () => {
  assert.equal(syntheticCorpus.length, 30);
  assert(syntheticCorpus.filter(item => item.noPhone).length >= 6);
  assert.equal(new Set(syntheticCorpus.map(row => row.goal)).size, 3);
  const input = valueMaterial([]);
  assert.equal(checklist(input, pack, "2028-01-01T00:00:00.000Z").readiness, "QUESTIONS_ONLY");
  assert.equal(new Set(Object.values(questionFor)).size, 3);
});

test("T14/B12 launch rejects real CI, emulator endpoint changes and paid integrations", () => {
  const env = { FIREBASE_PROJECT_ID: "demo-lira", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" };
  assert.equal(loadConfig(env).mode, "EMULATOR");
  assert.throws(() => loadConfig({ ...env, CI: "true", FIREBASE_PROJECT_ID: "real-lira" }));
  assert.throws(() => loadConfig({ ...env, FIRESTORE_EMULATOR_HOST: "firestore.googleapis.com:443" }));
  assert.throws(() => loadConfig({ ...env, ENABLE_GEMINI_FIXTURES: "true" }));
  assert.throws(() => loadConfig({ ...env, ENABLE_PAID_INTEGRATIONS: "true" }));
  assert.throws(() => loadConfig({ ...env, LIRA_MODE: "LAB" }));
  const hosted = { LIRA_MODE: "HOSTED_FIXTURE", LIRA_APPROVED_PROJECT_ID: "approved-fixtures", FIREBASE_PROJECT_ID: "approved-fixtures",
    LIRA_CURSOR_SECRET: "unit-only-32-byte-cursor-key-123", LIRA_HOST_ALLOWLIST: "demo.invalid" };
  assert.equal(loadConfig(hosted).raw, false);
  assert.throws(() => loadConfig({ ...hosted, ENABLE_RAW_UPLOADS: "true" }));
  assert.throws(() => loadConfig({ ...hosted, CI: "true" }));
  assert.throws(() => loadConfig({ ...hosted, LIRA_MODE: "AUTHORIZED_DESK" }));
});

test("Lyzr uses fixed synthetic source fields and a one-run local request cap", async () => {
  const agentId = "a".repeat(24);
  const configured = { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
    ENABLE_LYZR_FIXTURES: "true", LIRA_LYZR_CREDITS_APPROVED: "true", LIRA_LYZR_AGENT_ID: agentId,
    LIRA_LYZR_API_KEY: "fictional-key-for-test", LIRA_LYZR_MAX_CALLS: "1" };
  const config = loadConfig(configured);
  assert.equal(config.lyzr?.callLimit, 1);
  assert.throws(() => loadConfig({ ...configured, CI: "true" }), /Lyzr requires/);
  assert.throws(() => loadConfig({ ...configured, LIRA_LYZR_CREDITS_APPROVED: "false" }), /Lyzr requires/);
  assert.throws(() => loadConfig({ ...configured, LIRA_MODE: "AUTHORIZED_DESK" }), /Lyzr requires/);
  assert.throws(() => loadConfig({ ...configured, LIRA_LYZR_MAX_CALLS: "50" }), /Lyzr requires/);
  let requests = 0;
  const transport: typeof fetch = async (url, options) => {
    requests++;
    assert.equal(url, "https://agent-prod.studio.lyzr.ai/v3/inference/chat/");
    assert.equal(options?.redirect, "error");
    const data = JSON.parse(options!.body as string);
    assert.deepEqual(Object.keys(data).sort(), ["agent_id", "message", "session_id", "user_id"]);
    assert.equal(data.user_id, "lira-fictional-demo");
    assert.equal(data.agent_id, agentId);
    assert(data.session_id.startsWith(agentId + "-"));
    assert(data.message.includes("42/2A") && data.message.includes('"original":"42/2"'));
    assert(!data.message.includes("HOLDER") && !data.message.includes("customer-provided"));
    return Response.json({ response: JSON.stringify({ suggestion: "REVIEW_SOURCE" }) });
  };
  const model = new LyzrFixtureModel(config.lyzr!.apiKey, agentId, 1, transport);
  const signal = new AbortController().signal;
  await assert.rejects(model.propose({ goal: "inherit", fixtureId: "customer-provided" }, signal), /FIXTURE_MODEL_SCOPE_REQUIRED/);
  assert.deepEqual(await model.propose({ goal: "inherit", fixtureId: "mutation-conflict-v1" }, signal), { suggestion: "REVIEW_SOURCE" });
  await assert.rejects(model.propose({ goal: "inherit", fixtureId: "mutation-conflict-v1" }, signal), /FIXTURE_MODEL_LIMIT_REACHED/);
  assert.equal(requests, 1);
});

test("synthetic Kannada notice date tracks the selected day", () => {
  const notice = fixtureSource("notice-v1", "2026-12-13", "notice");
  assert.match(notice?.input.dateText ?? "", /೧೩.*2026-12-13/);
});

test("B10 canonical hashing and expired, tampered or wrong-scope signed cursors", () => {
  assert.equal(digest({ b: 1, a: 2 }), digest({ a: 2, b: 1 }));
  const cursor = new Cursor("fixture-secret");
  const signed = cursor.encode("org-one", ["1", "case"], now);
  assert.deepEqual(cursor.decode(signed, "org-one", now), ["1", "case"]);
  assert.throws(() => cursor.decode(signed.slice(0, -2) + "**", "org-one", now));
  assert.throws(() => cursor.decode(signed, "org-two", now));
  assert.throws(() => cursor.decode(signed, "org-one", "2026-12-09T10:30:00.000Z"));
});

test("B15 print font is bundled and Chromium adapter is available to the API", async () => {
  assert((await readFile("packages/reporting/assets/NotoSansKannada.ttf")).length > 100_000);
  assert.equal(typeof new ChromiumPrinter().pdf, "function");
});

test("document crop is bounded to the image for either drag direction", () => {
  assert.deepEqual(boundedCrop([120, 90], [-10, 10], 100, 80), { x: 0, y: 10, width: 100, height: 70 });
  assert.deepEqual(boundedCrop([10, 20], [30, 50], 100, 80), { x: 10, y: 20, width: 20, height: 30 });
  assert.equal(boundedCrop([1, 1], [2, 2], 100, 80), null);
  assert.equal(boundedCrop([NaN, 1], [20, 20], 100, 80), null);
});

test("state intake prompts remain advisory and never claim a registry connection", () => {
  for (const state of ["KA", "TS", "MH", "TN", "UP"] as const) {
    const plan = stateWorkflow(state);
    assert.equal(plan.status, "REVIEW_REQUIRED");
    assert.equal(plan.registryConnected, false);
    assert.equal(plan.legalReviewRequired, true);
    assert.equal(plan.records.length, 3);
  }
  assert.match(stateWorkflow("MH").records[0]!, /7\/12/);
  assert.match(stateWorkflow("UP").records[0]!, /Khatauni/);
});

test("offline draft encryption binds ciphertext to the owner and rejects changes", async () => {
  const envelope = await encryptDraft({ sample: "private" }, "a sufficiently long passphrase", "org/user");
  assert.deepEqual(await decryptDraft(envelope, "a sufficiently long passphrase", "org/user"), { sample: "private" });
  await assert.rejects(decryptDraft(envelope, "a sufficiently long passphrase", "other/user"));
  await assert.rejects(decryptDraft(envelope, "wrong passphrase here", "org/user"));
  const damaged = { ...envelope, ciphertext: [...envelope.ciphertext] };
  damaged.ciphertext[0] = damaged.ciphertext[0]! ^ 1;
  await assert.rejects(decryptDraft(damaged, "a sufficiently long passphrase", "org/user"));
});

