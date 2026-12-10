import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { Static } from "@sinclair/typebox";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { casePath, orgPath } from "../apps/api/core.js";
import { expectedReceipt } from "../apps/api/effects.js";
import { LiRAError } from "../packages/contracts/errors.js";
import type { CaseRecord, SandboxReceipt, Source } from "../packages/contracts/model.js";
import type { timeline } from "../packages/contracts/schema.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";

const phase = process.argv[2] ?? "run";
assert.match(phase, /^[a-z][a-z0-9-]{0,30}$/);
const start = "2026-12-10T03:00:00.000Z";
const at = (ms: number) => new Date(Date.parse(start) + ms).toISOString();
const org = "alert-sim", base = orgPath(org);
const pack = fixturePack("2026-12-01", "2027-01-01");
const seats = { operator: "OPERATOR", reviewer: "REVIEWER", outsider: "OPERATOR", receiver: "MOCK_RECEIVER" } as const;
type Seat = keyof typeof seats;
const token = (seat: Seat) => "alert-" + seat + "-synthetic-authentication-token";
const store = new MemoryStore();
const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
let now = start, requestId = 0;
const newApp = () => buildApp({ config, store, rate: 1500, clock: () => now, auth: { async verify(value) {
  const seat = (Object.keys(seats) as Seat[]).find(seat => value === token(seat));
  if (!seat) throw new LiRAError(401, "UNAUTHENTICATED");
  return seat;
} } });
let app = await newApp();
await store.transaction(async tx => {
  for (const [uid, role] of Object.entries(seats)) tx.put(base + "/members/" + uid, { uid, role, active: true });
  tx.put(base + "/packs/ka-demo", { id: "ka-demo", version: pack.version });
  tx.put(base + "/packs/ka-demo/versions/" + pack.version, pack);
});
function request(url: string, seat: Seat, method: "GET" | "POST" | "PATCH" = "GET", payload?: object, version?: number, key?: string) {
  return app.inject({ url, method, payload, headers: {
    authorization: "Bearer " + token(seat),
    ...(method === "GET" ? {} : { "idempotency-key": key ?? "alert-request-" + ++requestId }),
    ...(version === undefined ? {} : { "if-match": '"v' + version + '"' }),
  } });
}
type Response = Awaited<ReturnType<typeof request>>;
function ok<T>(response: Response, status = 200) {
  assert.equal(response.statusCode, status, response.body);
  return response.json<T>();
}
const failure = (response: Response) => response.statusCode >= 400 ? response.json().error.code : response.statusCode;
const grades: { id: string; group: string; scenario: string; expected: unknown; actual: unknown; pass: boolean; elapsedMs: number }[] = [];
async function stage(id: string) {
  const path = casePath(org, id);
  const sources: Source[] = (["NOTICE", "OFFICIAL_STATUS"] as const).map((kind, index) => ({
    id: "source-" + index, kind, issuer: "Fictional Revenue Desk", issuedOn: "2026-12-09",
    dateText: "ದಿನಾಂಕ ೦೯-೧೨-೨೦೨೬", reference: "fixture-" + index, version: "1",
    pages: 1, observedAt: start, checkedAt: start, assurance: "FIXTURE_ONLY", custody: "STRUCTURED_ONLY",
  }));
  const row: CaseRecord = { id, assigned: ["operator", "reviewer"], version: 1, revision: 1, stage: "EVIDENCE_REVIEW",
    material: { input: { goal: "sell", locale: "en", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "fixture-v1" },
      packVersion: pack.version, sources, facts: [], comparables: [], valuationId: null }, createdAt: start, updatedAt: start, legalHold: false };
  await store.transaction(async tx => tx.put(path, row));
  return { path, url: "/v1/" + path };
}
type Case = Awaited<ReturnType<typeof stage>>;
const read = async (c: Case, suffix = "/timeline") => ok<Static<typeof timeline>>(await request(c.url + suffix, "operator"));
const next = async (c: Case) => (await read(c)).followUp.nextReminder;
const source = async (c: Case) => (await read(c)).followUp.latestVerifiedSource;
const handoff = async (c: Case) => (await read(c)).followUp.latestSandboxHandoff;
const reminder = (c: Case, dueAt: string, key?: string, seat: Seat = "operator", version = 1) =>
  request(c.url + "/reminders", seat, "POST", { dueAt, label: "CHECK_STATUS" }, version, key);
const event = (c: Case, options: object = {}) => request(c.url + "/events/official", "operator", "POST",
  { sourceId: "source-0", kind: "NOTICE", disposition: "AVAILABLE", timezone: "Asia/Kolkata", ...options }, 1);
const verify = (c: Case, id: string, confirmed = true, seat: Seat = "reviewer") =>
  request(c.url + "/events/" + id + "/verify", seat, "POST", { confirmed }, 1);
async function reviewed(c: Case, options: object = {}) {
  const { id } = ok<{ id: string }>(await event(c, options), 201);
  ok(await verify(c, id));
  return id;
}
async function approved(c: Case) {
  const {'id': id, digest} = ok<{ id: string; digest: string }>(await request(c.url + "/proposals", "operator", "POST", {
    kind: "SANDBOX_QUESTION", audience: "MOCK_OFFICE", questionCode: "ASK_SURVEY_REQUIREMENTS", expiresMinutes: 1,
  }, 1), 201);
  ok(await request(c.url + "/proposals/" + id + "/decision", "reviewer", "POST", { approve: true, digest }));
  return id;
}
const enqueue = (c: Case, id: string, key?: string) => request(c.url + "/approved-actions/" + id + "/enqueue", "reviewer", "POST", {}, undefined, key);
const ack = (id: string, receiptKey = expectedReceipt(id)) => request("/v1/" + base + "/sandbox/inbox/" + id + "/ack", "receiver", "POST", { receiptKey });
async function queued(c: Case) { const id = await approved(c); ok(await enqueue(c, id), 202); return id; }
const restart = async () => { await app.close(); app = await newApp(); };
const recordEdit = (c: Case, edit: (row: CaseRecord) => CaseRecord) => store.transaction(async tx => tx.put(c.path, edit((await tx.get<CaseRecord>(c.path))!)));
const receiptEdit = (id: string, edit: (row: SandboxReceipt) => SandboxReceipt) => store.transaction(async tx => {
  const path = base + "/sandboxReceipts/" + id;
  tx.put(path, edit((await tx.get<SandboxReceipt>(path))!));
});
type Simulation = [name: string, expected: unknown, run: (c: Case) => Promise<unknown>];
const reminders: Simulation[] = [
  ["Empty follow-up displays no reminder", null, next],
  ["Future reminder stays pending", false, async c => { ok(await reminder(c, at(30000)), 201); return (await next(c))?.due; }],
  ["Exact due time survives API restart", true, async c => { ok(await reminder(c, at(30000)), 201); now = at(30000); await restart(); return (await next(c))?.due; }],
  ["Earlier reminder is selected independently of page size", true, async c => {
    ok(await reminder(c, at(90000)), 201); const { id } = ok<{ id: string }>(await reminder(c, at(30000)), 201);
    return (await read(c, "/alerts?limit=1")).followUp.nextReminder?.id === id;
  }],
  ["Past reminder timestamp is rejected", "INVALID_INTERNAL_DUE_DATE", async c => failure(await reminder(c, at(-1)))],
  ["Impossible calendar date is rejected", "INVALID_INTERNAL_DUE_DATE", async c => failure(await reminder(c, "2027-02-30T12:00:00.000Z"))],
  ["Reminder retry preserves a single event", { same: true, count: 1 }, async c => {
    const a = ok<{ id: string }>(await reminder(c, at(5000), "same-reminder"), 201);
    const b = ok<{ id: string }>(await reminder(c, at(5000), "same-reminder"), 201);
    return { same: a.id === b.id, count: (await read(c)).items.length };
  }],
  ["Reviewer cannot schedule an operator reminder", 403, async c => (await reminder(c, at(5000), undefined, "reviewer")).statusCode],
];
const sources: Simulation[] = [
  ["Pending update is excluded from verified summary", null, async c => { ok(await event(c), 201); return source(c); }],
  ["Source date and review time remain distinct", { unchanged: true, checked: true, tagged: true }, async c => {
    await reviewed(c); const row = await source(c);
    return { unchanged: row?.sourceDateText === "ದಿನಾಂಕ ೦೯-೧೨-೨೦೨೬", checked: row?.checkedAt === start, tagged: row?.evidence === "FIXTURE_ONLY" };
  }],
  ["Rejected source is excluded from alert feed", 0, async c => {
    const { id } = ok<{ id: string }>(await event(c), 201); ok(await verify(c, id, false)); return (await read(c, "/alerts")).items.length;
  }],
  ["Conflicting verified source points to alternate help", { state: "CONFLICT", alternate: true }, async c => {
    await reviewed(c, { disposition: "CONFLICT" }); const row = await source(c); return { state: row?.availability, alternate: !!row?.nextStep };
  }],
  ["Unavailable source keeps its distinct availability", "UNAVAILABLE", async c => { await reviewed(c, { disposition: "UNAVAILABLE" }); return (await source(c))?.availability; }],
  ["Source with invalidated pack is stale", "STALE", async c => {
    await reviewed(c); await recordEdit(c, row => ({ ...row, material: { ...row.material, packVersion: "old-pack" } }));
    return (await source(c))?.availability;
  }],
  ["Latest review wins independently of pagination", true, async c => {
    await reviewed(c); now = at(1000);
    const latest = await reviewed(c, { sourceId: "source-1", kind: "OFFICIAL_STATUS" });
    return (await read(c, "/timeline?limit=1")).followUp.latestVerifiedSource?.id === latest;
  }],
  ["Duplicate source version converges to one event", true, async c => ok<{ id: string }>(await event(c), 201).id === ok<{ id: string }>(await event(c), 201).id],
  ["Changing a duplicate source disposition produces a conflict", "SOURCE_EVENT_CONFLICT", async c => {
    ok(await event(c), 201); return failure(await event(c, { disposition: "CONFLICT" }));
  }],
  ["Operator cannot verify their own update", 403, async c => {
    const { id } = ok<{ id: string }>(await event(c), 201); return (await verify(c, id, true, "operator")).statusCode;
  }],
];
const sandbox: Simulation[] = [
  ["Queued handoff has no receipt", { status: "QUEUED", receipt: null }, async c => {
    await queued(c); const row = await handoff(c); return { status: row?.status, receipt: row?.receipt };
  }],
  ["Queued handoff expires at its deadline", "EXPIRED", async c => { await queued(c); now = at(60000); return (await handoff(c))?.status; }],
  ["Case revision change flags pending handoff for review", "NEEDS_REVIEW", async c => {
    await queued(c);
    ok(await request(c.url, "operator", "PATCH", { locale: "kn" }, 2));
    return (await handoff(c))?.status;
  }],
  ["Sandbox control pause flags pending handoff for review", "NEEDS_REVIEW", async c => { await queued(c); config.sandbox = false; return (await handoff(c))?.status; }],
  ["Reviewer assignment loss flags pending handoff for review", "NEEDS_REVIEW", async c => {
    await queued(c); await recordEdit(c, row => ({ ...row, assigned: ["operator"] })); return (await handoff(c))?.status;
  }],
  ["Duplicate enqueue produces a single task after restart", { same: true, count: 1 }, async c => {
    const id = await approved(c); const a = ok<{ id: string }>(await enqueue(c, id, "first-enqueue"), 202);
    await restart(); const b = ok<{ id: string }>(await enqueue(c, id, "retry-enqueue"), 202);
    return { same: a.id === b.id, count: (await store.list(base + "/sandboxInbox", { filters: [["caseId", "==", c.path.split("/").at(-1)!]], limit: 5 })).length };
  }],
  ["Independent acknowledgement replay preserves the original timestamp", { status: "ACKED_SANDBOX", receivedAt: start }, async c => {
    const id = await queued(c); ok(await ack(id)); await restart(); now = at(1000); ok(await ack(id));
    const result = await handoff(c); return { status: result?.status, receivedAt: result?.receipt?.receivedAt };
  }],
  ["Wrong receiver receipt key is rejected", "RECEIPT_CONFLICT", async c => failure(await ack(await queued(c), "wrong-receipt"))],
  ["Ack without persisted receipt displays an unknown result", "UNKNOWN_RESULT", async c => {
    const id = await queued(c); ok(await ack(id)); await store.transaction(async tx => tx.remove(base + "/sandboxReceipts/" + id));
    return (await handoff(c))?.status;
  }],
  ["Mismatched receipt key is withheld from summary and action detail", { summary: "UNKNOWN_RESULT", detail: "UNKNOWN_RESULT", receipt: null }, async c => {
    const id = await queued(c); ok(await ack(id)); await receiptEdit(id, row => ({ ...row, receiptKey: "sandbox-drift" }));
    const detail = ok<{ status: string; receipt: unknown }>(await request(c.url + "/actions/" + id, "operator"));
    return { summary: (await handoff(c))?.status, detail: detail.status, receipt: detail.receipt };
  }],
  ["An acknowledgement belonging to a different case is withheld", "UNKNOWN_RESULT", async c => {
    const id = await queued(c); ok(await ack(id)); await receiptEdit(id, row => ({ ...row, caseId: "other-case" })); return (await handoff(c))?.status;
  }],
  ["Unassigned staff cannot read another case's follow-up", 404, async c => { await queued(c); return (await request(c.url + "/timeline", "outsider")).statusCode; }],
];

try {
  for (const [group, suite] of [["Reminder", reminders], ["Verified source", sources], ["Handoff and recovery", sandbox]] as const) {
    for (const [scenario, expected, run] of suite) {
      const id = "ALT-" + String(grades.length + 1).padStart(2, "0");
      now = start;
      const began = performance.now();
      let actual: unknown;
      let pass = false;
      try { actual = await run(await stage(id)); assert.deepEqual(actual, expected); pass = true; }
      catch (error) { if (actual === undefined) actual = { error: String(error) }; }
      finally { config.sandbox = true; }
      grades.push({ id, group, scenario, expected, actual, pass, elapsedMs: Math.round(performance.now() - began) });
    }
  }
} finally { await app.close(); }
assert.equal(grades.length, 30);
const passed = grades.filter(row => row.pass).length;
const benchmarkHash = createHash("sha256").update(await readFile(new URL(import.meta.url))).digest("hex");
await mkdir("artifacts/benchmark", { recursive: true });
await writeFile("artifacts/benchmark/alert-" + phase + ".json", JSON.stringify({ benchmarkHash, passed, total: grades.length, grades }, null, 2) + "\n");
console.log(phase + " " + passed + "/" + grades.length);
for (const row of grades.filter(row => !row.pass)) console.log(row.id, row.scenario, JSON.stringify(row.actual));
process.exitCode = passed === grades.length ? 0 : 1;
