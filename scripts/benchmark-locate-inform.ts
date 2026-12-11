import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Static } from "@sinclair/typebox";
import sharp from "sharp";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { casePath, orgPath } from "../apps/api/core.js";
import { goals, imageRecords, informScenarios, readings, ready, required, textRecords, valuations } from "../fixtures/locate-inform-benchmark.js";
import { mutationPhoto } from "../fixtures/photo.js";
import { syntheticPdf } from "../fixtures/pdf.js";
import { LiRAError } from "../packages/contracts/errors.js";
import type { CaseRecord, Comparable, Goal, Material, ReviewInput, Source, SourceKind } from "../packages/contracts/model.js";
import type { checklistRead, explanationView, findingRead, sourceInventory, valuation } from "../packages/contracts/schema.js";
import { reviewFact } from "../packages/domain/policy.js";
import { LocalExtractor } from "../packages/evidence/importer.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";

const phase = process.argv[2] ?? "run";
assert.match(phase, /^[a-z][a-z0-9-]{0,30}$/);
const now = "2026-12-09T10:00:00.000Z";
const pack = fixturePack("2026-01-01", "2027-12-31");
const base = orgPath("simulation");
const simulationToken = (actor: string) => "simulation-" + actor + "-local-test-token-v1";
const store = new MemoryStore();
const extractor = new LocalExtractor();
const app = await buildApp({
  config: loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" }),
  store, rate: 1500, clock: () => now, auth: { async verify(token) {
    if (token === simulationToken("reviewer")) return "reviewer";
    if (token === simulationToken("operator")) return "operator";
    throw new LiRAError(401, "UNAUTHENTICATED");
  } },
});
await store.transaction(async tx => {
  tx.put(base + "/members/reviewer", { uid: "reviewer", role: "REVIEWER", active: true });
  tx.put(base + "/members/operator", { uid: "operator", role: "OPERATOR", active: true });
  tx.put(base + "/packs/ka-demo", { id: "ka-demo", version: pack.version });
  tx.put(base + "/packs/ka-demo/versions/" + pack.version, pack);
  tx.put(base + "/packs/ka-closed", { id: "ka-closed", version: "closed-v1" });
  tx.put(base + "/packs/ka-closed/versions/closed-v1", { ...pack, locality: "ka-closed", version: "closed-v1", validUntil: "2026-02-01" });
});

const groups = ["Locate PDF", "Locate OCR", "Locate comparison", "Locate review guard", "Inform guidance", "Inform valuation"] as const;
type Group = typeof groups[number];
const grades: { id: string; group: Group; scenario: string; input: unknown; expected: unknown; actual: unknown; pass: boolean; elapsedMs: number }[] = [];
async function grade(group: Group, scenario: string, input: unknown, expected: unknown, run: (id: string) => Promise<unknown>) {
  const id = "SIM-" + String(grades.length + 1).padStart(3, "0");
  const start = performance.now();
  let actual: unknown;
  let pass = false;
  try {
    actual = await run(id);
    assert.deepEqual(actual, expected);
    pass = true;
  } catch (error) {
    if (actual === undefined) actual = error instanceof LiRAError ? { error: error.code } : { error: String(error) };
  }
  grades.push({ id, group, scenario, input, expected, actual, pass, elapsedMs: Math.round(performance.now() - start) });
}

const source = (kind: SourceKind, id = kind.toLowerCase(), issuedOn = "2026-12-08"): Source => ({
  id, kind, issuer: "Fictional Desk", reference: id, version: "1", issuedOn, dateText: issuedOn,
  pages: 2, observedAt: now, checkedAt: now, assurance: "FIXTURE_ONLY", custody: "STRUCTURED_ONLY",
});
const entry = (id: string, fieldCode: ReviewInput["fieldCode"], original: string, pageIndex = 0): ReviewInput =>
  ({ fieldCode, original, state: "CONFIRMED_FROM_SOURCE", pointer: { sourceId: id, pageIndex, field: fieldCode.toLowerCase() } });
function material(goal: Goal, sources = required[goal].map(kind => source(kind))): Material {
  return { input: { goal, locale: "en", locality: "ka-demo", purpose: "ADVICE", consentVersion: "simulation-v1",
    ...(goal === "borrow" ? { lenderCode: "DEMO-COOP" } : {}) }, sources, packVersion: pack.version, facts: [], comparables: [], valuationId: null };
}
function addFacts(row: Material, entries: ReviewInput[]) {
  for (const input of entries) row.facts.push(reviewFact(input, "reviewer", "fact-" + row.facts.length, now));
}
async function stage(id: string, snapshot: Material, assigned = ["reviewer", "operator"]) {
  await store.transaction(async tx => tx.put(casePath("simulation", id), {
    id, material: snapshot, assigned, version: 1, revision: 1, stage: "EVIDENCE_REVIEW", createdAt: now, updatedAt: now, legalHold: false,
  } satisfies CaseRecord));
  return "/v1/" + base + "/cases/" + id;
}
function request(url: string, actor = "reviewer") {
  return app.inject({ url, headers: { authorization: "Bearer " + simulationToken(actor) } });
}
async function get<T>(url: string) {
  const response = await request(url);
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(response.headers["cache-control"], "no-store");
  return response.json<T>();
}
function post(url: string, payload: object, key: string, actor = "reviewer") {
  return app.inject({ url, method: "POST", payload, headers: {
    authorization: "Bearer " + simulationToken(actor), "if-match": '"v1"', "idempotency-key": "benchmark-" + key,
  } });
}

try {
  await get("/v1/" + base + "/me");
  for (const [name, parcelLabel, areaLabel, parcel, area] of textRecords) {
    const pages = name.startsWith("Multiple") ? 2 : 1;
    await grade("Locate PDF", name, { parcelLabel, areaLabel, parcel, area, pages },
      { pages, parcel, area, sourcePointer: true }, async id => {
        const result = await extractor.extract(syntheticPdf([parcelLabel + ": " + parcel, areaLabel + ": " + area], pages), "pdf", id);
        return { pages: result.pages, parcel: result.candidates.find(row => row.fieldCode === "PARCEL")?.original ?? null,
          area: result.candidates.find(row => row.fieldCode === "EXTENT")?.original ?? null,
          sourcePointer: result.candidates.some(row => row.pointer.sourceId === id && row.pointer.pageIndex === pages - 1 && row.pointer.field?.startsWith("line-")) };
      });
  }
  for (const [name, format, width, quality, faded] of imageRecords) {
    await grade("Locate OCR", name, { format, width, quality, faded }, { parcel: "42/2A", area: "1 acre 16 guntas", ocrPointers: true }, async id => {
      const bytes = await sharp(await mutationPhoto(faded)).resize({ width }).toFormat(format, { quality }).toBuffer();
      const result = await extractor.extract(bytes, format, id);
      const parcel = result.candidates.find(row => row.fieldCode === "PARCEL");
      const area = result.candidates.find(row => row.fieldCode === "EXTENT");
      return { parcel: parcel?.original ?? null, area: area?.original ?? null,
        ocrPointers: [parcel, area].every(row => row?.pointer.sourceId === id && row.pointer.pageIndex === 0 && row.pointer.field?.startsWith("ocr-line-")) };
    });
  }
  for (const [name, field, a, b, finding] of readings) {
    await grade("Locate comparison", name, { field, a, b }, {
      reason: finding, originals: finding ? [a, b] : [], pages: finding ? [0, 1] : [], reviewedSources: ["rtc", "mutation"],
    }, async id => {
      const path = await stage(id, material("inherit"));
      const response = await post(path + "/facts/review", { entries: [entry("rtc", field, a), entry("mutation", field, b, 1)] }, id);
      assert.equal(response.statusCode, 200, response.body);
      const finding = (await get<Static<typeof findingRead>>(path + "/findings")).items[0];
      const inventory = await get<Static<typeof sourceInventory>>(path + "/sources");
      return { reason: finding?.reason ?? null, originals: finding?.sources.map(row => row.original) ?? [],
        pages: finding?.sources.map(row => row.pointer.pageIndex) ?? [],
        reviewedSources: inventory.items.filter(row => row.reviewedFields.length).map(row => row.source.id) };
    });
  }
  const valid = entry("rtc", "PARCEL", "42/2");
  const guardCases = [
    ["Other case's evidence ID", [entry("foreign", "PARCEL", "42/2")], "reviewer", 404],
    ["Unassigned reviewer", [valid], "reviewer", 404],
    ["Operator attempts confirmation", [valid], "operator", 403],
    ["Negative page", [entry("rtc", "PARCEL", "42/2", -1)], "reviewer", 400],
    ["Page past the document", [entry("rtc", "PARCEL", "42/2", 2)], "reviewer", 422],
    ["No field or crop", [{ ...valid, pointer: { sourceId: "rtc", pageIndex: 0 } }], "reviewer", 422],
    ["Crop beyond page", [{ ...valid, pointer: { sourceId: "rtc", pageIndex: 0, bounds: [0.8, 0.8, 0.3, 0.3] } }], "reviewer", 422],
    ["Duplicated field pointer", [valid, valid], "reviewer", 422],
  ] as const;
  for (const [name, entries, actor, status] of guardCases) {
    await grade("Locate review guard", name, { actor, entries }, { status, reviewedFields: 0 }, async id => {
      const path = await stage(id, material("inherit"), name === "Unassigned reviewer" ? ["operator"] : undefined);
      const response = await post(path + "/facts/review", { entries }, id, actor);
      const record = await store.get<CaseRecord>(casePath("simulation", id));
      return { status: response.statusCode, reviewedFields: record?.material.facts.length };
    });
  }

  for (const goal of goals) for (const scenario of informScenarios) {
    const row = material(goal);
    const support = required[goal][1]!;
    const supportDesk = goal === "inherit" ? "REVENUE" : "REGISTRATION";
    const homeDesk = goal === "inherit" ? "REVENUE" : goal === "sell" ? "REGISTRATION" : "LENDER";
    let [readiness, action, desk] = ready[goal];
    const blocked = "SOURCE_UNAVAILABLE";
    if (scenario === "missing-rtc") {
      row.sources = row.sources.filter(item => item.kind !== "RTC");
      [readiness, action, desk] = [blocked, "SOURCE_RTC", "REVENUE"];
    } else if (scenario === "stale-rtc" || scenario === "future-rtc") {
      row.sources[0] = source("RTC", "rtc", scenario === "stale-rtc" ? "2025-12-08" : "2026-12-10");
      [readiness, action, desk] = [blocked, "SOURCE_RTC", "REVENUE"];
    } else if (scenario === "missing-support" || scenario === "stale-support") {
      if (scenario === "missing-support") row.sources.splice(1, 1);
      else row.sources[1] = source(support, support.toLowerCase(), "2025-11-03");
      [readiness, action, desk] = [blocked, "SOURCE_" + support, supportDesk];
    } else if (scenario === "expired-pack" || scenario === "wrong-pack-version") {
      row.packVersion = "closed-v1";
      if (scenario === "expired-pack") row.input.locality = "ka-closed";
      [readiness, action, desk] = ["QUESTIONS_ONLY", "PACK_UNAVAILABLE", homeDesk];
    }
    if (!["missing-rtc", "unreviewed-rtc"].includes(scenario)) {
      addFacts(row, [entry("rtc", "PARCEL", "42/2"), entry("rtc", "EXTENT", scenario === "unknown-area" ? "2 bigha" : "1.5 acre")]);
    } else if (scenario === "unreviewed-rtc") [readiness, action, desk] = [blocked, "REVIEW_PARCEL", "REVENUE"];
    if (scenario === "parcel-conflict" || scenario === "extent-conflict") {
      const field = scenario === "parcel-conflict" ? "PARCEL" : "EXTENT";
      row.sources.push(source("MUTATION", "second"));
      addFacts(row, [entry("second", field, field === "PARCEL" ? "42/2A" : "1 acre 16 guntas")]);
      [readiness, action, desk] = ["REVIEW_REQUIRED", field + "_MISMATCH", "SURVEY"];
    }
    if (scenario === "unknown-area") [readiness, action, desk] = ["REVIEW_REQUIRED", "EXTENT_UNRESOLVED", "REVENUE"];
    await grade("Inform guidance", goal + " " + scenario, { goal, scenario }, { readiness, action, desk, parity: true, question: true, duplicateExtent: false,
      resolutionState: scenario === "unknown-area" ? "UNRESOLVED" : null }, async id => {
      const path = await stage(id, row);
      const en = await get<Static<typeof checklistRead>>(path + "/checklist?locale=en");
      const kn = await get<Static<typeof explanationView>>(path + "/explanation?locale=kn");
      const first = en.guidance.actions[0];
      const translated = kn.guidance.actions[0];
      const parity = en.readiness === kn.readiness && JSON.stringify(en.guidance.actions.map(a => [a.code, a.state, a.desk, a.evidence, a.readings])) ===
        JSON.stringify(kn.guidance.actions.map(a => [a.code, a.state, a.desk, a.evidence, a.readings]));
      return { readiness: en.readiness, action: first?.code, desk: first?.desk, parity,
        question: !!first?.question.endsWith("?") && !!translated?.question.endsWith("?") && /[\u0c80-\u0cff]/.test(translated.question),
        duplicateExtent: scenario === "unknown-area" && en.guidance.actions.some(a => a.code === "REVIEW_EXTENT"),
        resolutionState: scenario === "unknown-area" ? first?.state : null };
    });
  }

  for (const [name, variant, outcome, min, max] of valuations) {
    await grade("Inform valuation", name, { variant }, { outcome, min: min ?? null, max: max ?? null,
      separate: true, actionable: true }, async id => {
      const row = material("borrow");
      addFacts(row, [entry("rtc", "PARCEL", "42/2"), ...(variant === "no-subject" ? [] : [entry("rtc", "EXTENT", "1.5 acre")])]);
      if (variant === "subject-conflict") {
        row.sources.push(source("MUTATION", "mutation"));
        addFacts(row, [entry("mutation", "PARCEL", "42/2A")]);
      }
      if (variant === "old-pack") {
        row.packVersion = "closed-v1";
        row.input.locality = "ka-closed";
      }
      const rates = variant === "nine" || variant === "ten" ?
        Array.from({ length: variant === "nine" ? 9 : 10 }, (_, i) => 98 + i) : variant === "four" ? [98, 100, 104, 108] :
          variant === "dispersed" ? [10, 50, 100, 170, 250] : [98, 100, 104, 108, 112];
      row.comparables = rates.map((rate, index) => {
        const ref = "sample-" + index;
        row.sources.push(source("SALE_COMPARABLE", ref));
        return { id: ref, sourceId: ref, locality: row.input.locality, landType: "AGRICULTURAL",
          transactionRef: variant === "duplicate" && index === 1 ? "sample-0" : ref, group: "group-" + (variant === "one-group" ? 0 : index % 2),
          completedOn: variant === "old-sale" && index === 0 ? "2024-12-01" : variant === "future-sale" && index === 0 ? "2026-12-10" : "2026-11-01",
          considerationPaise: String(rate * 1_000_000), extent: "1 acre", saleKind: variant === "listing" && index === 0 ? "LISTING" : "COMPLETED",
          related: variant === "related" && index === 0, state: "INCLUDED", reason: "FIXTURE" } satisfies Comparable;
      });
      const path = await stage(id, row);
      const before = await get<Static<typeof checklistRead>>(path + "/checklist");
      const response = await post(path + "/price-range/evaluate", {}, id);
      assert.equal(response.statusCode, 201, response.body);
      const stored = await get<Static<typeof valuation>>(path + "/price-ranges/" + response.json().id);
      const after = await get<Static<typeof checklistRead>>(path + "/checklist");
      assert.deepEqual(after.borrowingValuation?.result, stored);
      return { outcome: stored.status === "RANGE" ? stored.confidence : stored.reason,
        min: stored.status === "RANGE" ? stored.minPaise : null, max: stored.status === "RANGE" ? stored.maxPaise : null,
        separate: before.readiness === after.readiness && before.borrowingValuation?.status === "NOT_EVALUATED",
        actionable: stored.status === "RANGE" || (after.borrowingValuation?.status === "EVALUATED" && !!after.borrowingValuation.advice?.question.endsWith("?")) };
    });
  }
} finally { await app.close(); }

assert.equal(grades.length, 100);
const output = join("artifacts", "benchmark");
await mkdir(output, { recursive: true });
const scores = Object.fromEntries(groups.map(group => {
  const cases = grades.filter(grade => grade.group === group);
  return [group, { passed: cases.filter(grade => grade.pass).length, total: cases.length }];
}));
const passed = grades.filter(grade => grade.pass).length;
const hash = createHash("sha256");
for (const file of ["fixtures/locate-inform-benchmark.ts", "scripts/benchmark-locate-inform.ts"]) {
  hash.update(await readFile(file));
}
await writeFile(join(output, "locate-inform-" + phase + ".json"), JSON.stringify({
  benchmarkHash: hash.digest("hex"), passed, total: grades.length, scores, grades,
}, null, 2) + "\n");
console.log(phase + " " + passed + "/" + grades.length);
console.table(scores);
for (const failure of grades.filter(grade => !grade.pass)) console.log(failure.id, failure.scenario, JSON.stringify(failure.actual));
process.exitCode = passed === grades.length ? 0 : 1;
