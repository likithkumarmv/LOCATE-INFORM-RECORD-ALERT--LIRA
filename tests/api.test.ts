import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { test } from "node:test";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { casePath, orgPath } from "../apps/api/core.js";
import { LyzrFixtureModel } from "../apps/api/lyzr.js";
import { LiRAError } from "../packages/contracts/errors.js";
import type { CaseRecord, Source, Valuation } from "../packages/contracts/model.js";
import { MemoryStore } from "../packages/firebase/store.js";
import type { SyntheticModel } from "../packages/domain/ports.js";
import { fixturePack } from "../packs/karnataka.js";

const date = "2026-12-09T10:00:00.000Z";
const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const token = "synthetic-operator-token-aaaaaaaaaaaaaaaaaaaa";
const endpoint = "/v1/orgs/org-a";
const create = { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "test-v1" } as const;
async function setup(model?: SyntheticModel, override = config, rate = 240) {
  const store = new MemoryStore();
  await store.transaction(async tx => {
    tx.put(orgPath("org-a") + "/members/operator", { uid: "operator", role: "OPERATOR", active: true });
    tx.put(orgPath("org-a") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("org-a") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
  });
  const app = await buildApp({ store, model, rate, config: override, clock: () => date, auth: { async verify(value) {
    if (value !== token) throw new LiRAError(401, "UNAUTHENTICATED");
    return "operator";
  } } });
  return { app, store };
}
const headers = { authorization: "Bearer " + token, "idempotency-key": "testing-key-01" };

test("issued packet and unconsumed approval cannot survive an additive evidence change", async () => {
  const store = new MemoryStore();
  await store.transaction(async tx => {
    for (const [uid, role] of [["operator", "OPERATOR"], ["reviewer", "REVIEWER"]]) tx.put(orgPath("org-a") + "/members/" + uid, { uid, role, active: true });
    tx.put(orgPath("org-a") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("org-a") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
  });
  const app = await buildApp({ store, config, clock: () => date, auth: { async verify(value) { value = value.replace(/-synthetic-token-aaaaaaaaaaaaaaaaaaaa$/, ""); if (!["operator", "reviewer"].includes(value)) throw new LiRAError(401, "UNAUTHENTICATED"); return value; } } });
  let key = 0;
  const call = (uid: string, path: string, body?: object, version?: number) => app.inject({ url: path, method: body ? "POST" : "GET", payload: body,
    headers: { authorization: "Bearer " + uid + "-synthetic-token-aaaaaaaaaaaaaaaaaaaa", "idempotency-key": "evidence-invalidation-" + ++key, ...(version ? { "if-match": '"v' + version + '"' } : {}) } });
  try {
    const made = await call("operator", endpoint + "/cases", create);
    assert.equal(made.statusCode, 201, made.body);
    const id = made.json().id, base = endpoint + "/cases/" + id, storage = casePath("org-a", id);
    await store.transaction(async tx => { const row = await tx.get<CaseRecord>(storage); tx.put(storage, { ...row!, assigned: ["operator", "reviewer"] }); });
    const proposals: { id: string; digest: string }[] = [];
    for (let i = 0; i < 2; i++) {
      const row = await store.get<CaseRecord>(storage);
      const proposed = await call("operator", base + "/proposals", { kind: "ISSUE_PACKET", audience: "APPLICANT_PRINT", questionCode: "ASK_REVENUE_REQUIREMENTS" }, row!.version);
      assert.equal(proposed.statusCode, 201, proposed.body);
      const p = proposed.json(); proposals.push(p);
      const decision = await call("reviewer", base + "/proposals/" + p.id + "/decision", { approve: true, digest: p.digest });
      assert.equal(decision.statusCode, 200, decision.body);
    }
    const issued = await call("reviewer", base + "/packets", { approvalId: proposals[0]!.id });
    assert.equal(issued.statusCode, 201, issued.body);
    assert.equal((await call("operator", base + "/packets/" + proposals[0]!.id)).statusCode, 200);
    await store.transaction(async tx => tx.put(storage + "/v2/filing", { id: "filing", civilSuit: true }));
    assert.equal((await call("operator", base + "/packets/" + proposals[0]!.id)).statusCode, 422);
    const stale = await call("reviewer", base + "/packets", { approvalId: proposals[1]!.id });
    assert.equal(stale.statusCode, 422, stale.body);
    assert.equal(stale.json().error.code, "APPROVAL_EVIDENCE_STALE");
    const records = await call("reviewer", base + "/records");
    assert.equal(records.json().items.find((row: { id: string }) => row.id === proposals[0]!.id).packet.status, "REVIEW_REQUIRED");
  } finally { await app.close(); }
});
test("the payment webhook rejects oversized raw bodies before buffering them", async () => {
  const { app } = await setup();
  try {
    const response = await app.inject({ method: "POST", url: "/v1/payments/razorpay/webhook", headers: { "content-type": "application/json" }, payload: '"' + "a".repeat(128 * 1024) + '"' });
    assert.equal(response.statusCode, 413, response.body);
  } finally { await app.close(); }
});
test("land-law references are jurisdiction and goal scoped, and ask for local checks", async () => {
  const { app } = await setup();
  try {
    const ka = await app.inject({ url: "/v1/public/land-law/KA?goal=borrow" });
    assert.equal(ka.statusCode, 200, ka.body);
    assert.equal(ka.json().status, "SOURCE_REFERENCE_ONLY");
    assert(ka.json().items.some((record: { id: string }) => record.id === "in-mortgage"));
    assert(ka.json().items.some((record: { id: string }) => record.id === "ka-2020-reforms-amendment"));
    for (const state of ["AP", "KA", "KL", "TN", "TS", "PY"]) {
      const local = await app.inject({ url: "/v1/public/land-law/" + state + "?goal=sell" });
      assert.equal(local.statusCode, 200, local.body);
      assert(local.json().items.some((record: { jurisdiction: string }) => record.jurisdiction === state));
      assert(local.json().sourceDirectory.length >= 2);
      assert.deepEqual(local.json().corpus.sources.map((row: { id: string }) => row.id),
        local.json().sourceDirectory.map((row: { id: string }) => row.id));
      assert.deepEqual(local.json().corpus.matches, []);
      assert(local.json().items.every((record: { jurisdiction: string }) => ["IN", state].includes(record.jurisdiction)));
    }
    const tn = await app.inject({ url: "/v1/public/land-law/TN?goal=inherit&q=tahsildar" });
    assert.equal(tn.json().coverage, "SELECTED_CENTRAL_AND_LOCAL");
    assert.deepEqual(tn.json().items.map((row: { id: string }) => row.id), ["tn-patta"]);
    const ts = await app.inject({ url: "/v1/public/land-law/TS?goal=inherit" });
    assert(ts.json().sourceDirectory.some((record: { id: string; kind: string }) =>
      record.id === "ts-ror-2020" && record.kind === "HISTORICAL_LEGISLATION"));
    assert(!ts.json().items.some((record: { title: string }) => record.title.includes("Pattadar Pass Books Act, 2020")));
    assert.equal((await app.inject({ url: "/v1/public/land-law/KA?goal=keep" })).statusCode, 200);
    assert.equal((await app.inject({ url: "/v1/public/land-law/XX?goal=sell" })).statusCode, 404);
  } finally { await app.close(); }
});
test("T06/T10/B03/B10 schemas, ETags, no-store, malformed and idempotency mismatch", async () => {
  const { app } = await setup();
  try {
    const anon = await app.inject({ url: endpoint + "/cases" });
    assert.equal(anon.statusCode, 401);
    const extra = await app.inject({ method: "POST", url: endpoint + "/cases", headers, payload: { ...create, extra: "bad" } });
    assert.equal(extra.statusCode, 400, extra.body);
    const response = await app.inject({ method: "POST", url: endpoint + "/cases", headers, payload: create });
    assert.equal(response.statusCode, 201, response.body);
    assert.equal(response.headers.etag, '"v1"');
    assert.equal(response.headers["cache-control"], "no-store");
    const replay = await app.inject({ method: "POST", url: endpoint + "/cases", headers, payload: create });
    assert.deepEqual(replay.json(), response.json());
    const altered = await app.inject({ method: "POST", url: endpoint + "/cases", headers, payload: { ...create, goal: "sell" } });
    assert.equal(altered.statusCode, 409, altered.body);
    const path = endpoint + "/cases/" + response.json().id;
    const patch = { method: "PATCH" as const, url: path, payload: { locale: "en" }, headers };
    assert.equal((await app.inject(patch)).statusCode, 428);
    const results = await Promise.all(["patch-case-key-1", "patch-case-key-2"].map(key =>
      app.inject({ ...patch, headers: { ...headers, "if-match": '"v1"', "idempotency-key": key } })));
    assert.deepEqual(results.map(row => row.statusCode).sort(), [200, 412]);
    const unsignedQuery = await app.inject({ url: endpoint + "/cases?limit=51", headers });
    assert.equal(unsignedQuery.statusCode, 400);
    const spec = app.swagger();
    assert("paths" in spec && spec.paths!["/v1/orgs/{orgId}/cases/{caseId}/sources/import"]);
  } finally { await app.close(); }
});

test("B04 hosted raw rejected before auth/parser and desk origin guard T10", async () => {
  const { app } = await setup(undefined, { ...config, mode: "HOSTED_FIXTURE", raw: false, hosts: ["demo.invalid"] });
  try {
    const response = await app.inject({ method: "POST", url: endpoint + "/cases/cid/sources/import", headers: {
      host: "demo.invalid", "content-type": "multipart/form-data; boundary=broken",
    }, payload: "should not parse" });
    assert.equal(response.statusCode, 415, response.body);
    assert.equal(response.json().error.code, "RAW_UPLOAD_DISABLED");
    const forbidden = await app.inject({ url: "/v1/health/live", headers: { host: "wrong.example" } });
    assert.equal(forbidden.statusCode, 403);
  } finally { await app.close(); }
});

test("T11/T13 public help is anonymous and case-invariant", async () => {
  const { app, store } = await setup();
  try {
    const url = "/v1/public/help/ka-demo?locale=kn";
    const first = await app.inject({ url });
    const second = await app.inject({ url, headers: { authorization: "Bearer unrelated", "x-private-case": "unrecorded" } });
    assert.equal(first.statusCode, 200, first.body);
    assert.deepEqual(first.json(), second.json());
    assert.equal(first.json().phoneRequired, false);
    assert.match(first.json().primary.name, /[\u0C80-\u0CFF]/);
    assert.notDeepEqual(first.json().primary, first.json().alternate);
    assert.equal((await store.list(orgPath("org-a") + "/audit", { limit: 10 })).length, 0);
  } finally { await app.close(); }
});

test("India directory covers 28 states and eight union territories without case access or outbound lookups", async () => {
  const { app, store } = await setup();
  const originalFetch = globalThis.fetch;
  let outgoing = 0;
  globalThis.fetch = () => { outgoing++; return Promise.reject(new Error("Unexpected network request")); };
  try {
    const list = await app.inject({ url: "/v1/public/jurisdictions" });
    assert.equal(list.statusCode, 200, list.body);
    const entries = list.json().jurisdictions as { code: string; kind: string; syntheticDeskDemo: boolean }[];
    assert.equal(new Set(entries.map(row => row.code)).size, 36);
    assert.equal(entries.filter(row => row.kind === "STATE").length, 28);
    assert.equal(entries.filter(row => row.kind === "UNION_TERRITORY").length, 8);
    assert.deepEqual(entries.filter(row => row.syntheticDeskDemo).map(row => row.code), ["KA"]);
    for (const row of entries) {
      const detail = await app.inject({ url: "/v1/public/jurisdictions/" + row.code.toLowerCase() });
      assert.equal(detail.statusCode, 200, detail.body);
      const { jurisdiction } = detail.json();
      assert.equal(jurisdiction.code, row.code);
      assert.equal(jurisdiction.publicService, "SOURCE_DIRECTORY");
      assert(jurisdiction.links.some((link: { kind: string }) => link.kind === "LEGAL_AID"));
      for (const link of jurisdiction.links) {
        for (const key of ["url", "citedBy"] as const) {
          const url = new URL(link[key]);
          assert.equal(url.protocol, "https:");
          assert(/\.(gov|nic)\.in$/.test(url.hostname));
          assert.equal(url.username + url.password, "");
        }
      }
      if (row.code === "ND") assert.deepEqual(jurisdiction.links.flatMap((link: { area?: string }) => link.area ? [link.area] : []),
        ["Dadra and Nagar Haveli", "Daman and Diu"]);
    }
    assert.equal((await app.inject({ url: "/v1/public/jurisdictions/XX" })).statusCode, 404);
    assert.equal((await app.inject({ url: "/v1/public/jurisdictions/ND?caseId=example" })).statusCode, 400);
    assert.equal((await store.list(orgPath("org-a") + "/audit", { limit: 10 })).length, 0);
    assert.equal(outgoing, 0);
  } finally { globalThis.fetch = originalFetch; await app.close(); }
});
 
test("T14 authority unavailable or quota never gives a successful mutation", async () => {
  const { app, store } = await setup(undefined, config, 1);
  store.ready = async () => { throw new Error("offline"); };
  try {
    assert.equal((await app.inject({ url: "/v1/health/ready" })).statusCode, 503);
    assert.equal((await app.inject({ url: "/v1/public/help/ka" })).statusCode, 200);
    assert.equal((await app.inject({ url: endpoint + "/me", headers })).statusCode, 200);
    assert.equal((await app.inject({ url: endpoint + "/me", headers })).statusCode, 429);
  } finally { await app.close(); }
});

test("T20/B09 malformed and quota model results fall back with two-call revision cap", async () => {
  let calls = 0;
  const { app } = await setup({ async propose(input) {
    assert.deepEqual(Object.keys(input).sort(), ["fixtureId", "goal"]);
    if (++calls === 1) return { suggestion: "REVIEW_SOURCE", url: "unexpected" };
    throw new LiRAError(429, "PROVIDER_QUOTA");
  } });
  try {
    const result = await app.inject({ method: "POST", url: endpoint + "/cases", headers, payload: create });
    assert.equal(result.statusCode, 201, result.body);
    const url = endpoint + "/cases/" + result.json().id + "/agent-runs";
    const traces = [];
    for (let index = 1; index <= 3; index++) {
      const run = await app.inject({ method: "POST", url, headers: { ...headers, "idempotency-key": "model-run-" + index, "if-match": '"v1"' },
        payload: { fixtureId: "rtc-clean-v1" } });
      assert.equal(run.statusCode, 202, run.body);
      for (let count = 0; count < 20; count++) {
        const trace = await app.inject({ url: url + "/" + run.json().id, headers });
        assert.equal(trace.statusCode, 200, trace.body);
        if (trace.json().state === "COMPLETED") { traces.push(trace.json()); break; }
        await wait(15);
      }
    }
    assert.equal(calls, 2);
    assert.deepEqual(traces.map(row => row.provider), ["INVALID", "LIMITED", "LIMITED"]);
    assert(traces.every(row => row.steps.length <= 5 && row.nextActionCode === "ASK_REVENUE_REQUIREMENTS"));
  } finally { await app.close(); }
});

test("Day 2 guidance withholds expired or paused numeric valuation without changing the enquiry", async () => {
  const settings = { ...config, numeric: true };
  const { app, store } = await setup(undefined, settings);
  const id = "inform-test";
  const path = casePath("org-a", id);
  const source: Source = {
    id: "rtc", kind: "RTC", issuer: "Fictional Record Desk", reference: "fictional-rtc", issuedOn: "2026-12-07", dateText: "2026-12-07",
    version: "1", pages: 1, observedAt: date, checkedAt: date, assurance: "FIXTURE_ONLY", custody: "STRUCTURED_ONLY",
  };
  const record: CaseRecord = { id, assigned: ["operator"], version: 1, revision: 1, stage: "EVIDENCE_REVIEW",
    material: { input: { ...create, goal: "borrow" }, packVersion: "ka-fictional-v1", sources: [source], facts: [], comparables: [], valuationId: "range" },
    createdAt: date, updatedAt: date, legalHold: false };
  const range: Valuation = { id: "range", checkedAt: date, methodVersion: "fixture-comp-v1", packVersion: "ka-fictional-v1",
    reviewedRevision: 1, sourceRefs: ["rtc"], basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC",
    status: "RANGE", currency: "INR", unit: "PAISE", minPaise: "147000000", maxPaise: "168000000", count: 5,
    confidence: "LOW", method: "MIN_MAX", sampledFrom: "2026-12-01", sampledTo: "2026-12-05" };
  await store.transaction(async tx => {
    tx.put(path, record);
    tx.put(path + "/valuations/range", range);
  });
  const read = async () => {
    const response = await app.inject({ url: endpoint + "/cases/" + id + "/explanation?locale=en", headers });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  };
  try {
    const evaluated = await read();
    assert.equal(evaluated.borrowingValuation.result.minPaise, range.minPaise);
    settings.numeric = false;
    const paused = await read();
    assert.deepEqual(paused.borrowingValuation, { status: "NUMERIC_RELEASE_PAUSED", result: null });
    assert.deepEqual(paused.guidance, evaluated.guidance);
    settings.numeric = true;
    await store.transaction(async tx => {
      tx.put(path, { ...record, material: { ...record.material, sources: [{ ...source, issuedOn: "2025-01-01" }] } });
    });
    const stale = await read();
    assert.deepEqual(stale.borrowingValuation, { status: "RECHECK_REQUIRED", result: null });
    assert.equal(stale.guidance.actions[0].evidence[0].freshness, "STALE");
  } finally { await app.close(); }
});

test("Day 2 rehearses one Lyzr fixture suggestion over a mocked transport and preserves the deterministic guidance", async () => {
  let calls = 0;
  const model = new LyzrFixtureModel("fixture-key", "fixture-agent", 1, async (_url, request) => {
    calls++;
    const input = JSON.parse(JSON.parse(String(request?.body)).message);
    assert.equal(input.goal, "inherit");
    assert.deepEqual(input.examples.map((example: { fixtureId: string }) => example.fixtureId), ["rtc-clean-v1", "mutation-conflict-v1"]);
    return Response.json({ response: JSON.stringify({ suggestion: "REVIEW_SOURCE" }) });
  });
  const { app } = await setup(model);
  try {
    const result = await app.inject({ method: "POST", url: endpoint + "/cases", headers, payload: create });
    assert.equal(result.statusCode, 201, result.body);
    const path = endpoint + "/cases/" + result.json().id;
    const initial = (await app.inject({ url: path + "/explanation?locale=kn", headers })).json();
    const url = path + "/agent-runs";
    const submitted = await app.inject({ method: "POST", url, headers: { ...headers, "if-match": '"v1"' },
      payload: { fixtureId: "mutation-conflict-v1" } });
    assert.equal(submitted.statusCode, 202, submitted.body);
    const id = submitted.json().id;
    let run;
    for (let attempt = 0; attempt < 20; attempt++) {
      run = (await app.inject({ url: url + "/" + id, headers })).json();
      if (run.state === "COMPLETED") break;
      await wait(15);
    }
    assert.equal(calls, 1);
    assert.equal(run.provider, "AVAILABLE");
    assert.equal(run.providerEngine, "LYZR");
    assert.equal(run.providerSuggestion, "REVIEW_SOURCE");
    assert.equal(run.nextActionCode, "ASK_REVENUE_REQUIREMENTS");
    const after = (await app.inject({ url: path + "/explanation?locale=kn", headers })).json();
    assert.deepEqual(after.guidance, initial.guidance);
  } finally { await app.close(); }
});
