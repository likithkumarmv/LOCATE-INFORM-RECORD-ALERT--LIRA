import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Static } from "@sinclair/typebox";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { casePath, orgPath } from "../apps/api/core.js";
import { LiRAError } from "../packages/contracts/errors.js";
import type { CaseRecord, Comparable, Goal, Proposal, Source } from "../packages/contracts/model.js";
import type { caseRecords, packet } from "../packages/contracts/schema.js";
import { reviewFact } from "../packages/domain/policy.js";
import { pdfTool } from "../packages/evidence/importer.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { ChromiumPrinter, type PrintDocument } from "../packages/reporting/print.js";
import { fixturePack } from "../packs/karnataka.js";

const phase = process.argv[2] ?? "run";
assert.match(phase, /^[a-z][a-z0-9-]{0,30}$/);
const org = "record-sim";
const base = orgPath(org);
const start = "2026-12-09T10:00:00.000Z";
let now = start;
let beforePrint: (() => Promise<void>) | undefined;
const store = new MemoryStore();
const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const pack = fixturePack("2026-12-01", "2027-01-01");
const printer = new ChromiumPrinter();
const seats = { operator: "OPERATOR", reviewer: "REVIEWER", outsider: "REVIEWER" } as const;
type Seat = keyof typeof seats;
const token = (seat: Seat) => "record-test-" + seat + "-synthetic-bearer-v1";
await store.transaction(async tx => {
  for (const seat of Object.keys(seats) as Seat[]) tx.put(base + "/members/" + seat, { uid: seat, role: seats[seat], active: true });
  tx.put(base + "/packs/ka-demo", { id: "ka-demo", version: pack.version });
  tx.put(base + "/packs/ka-demo/versions/" + pack.version, pack);
});
const app = await buildApp({
  config, store, rate: 1500, clock: () => now,
  auth: { async verify(value) {
    const seat = (Object.keys(seats) as Seat[]).find(seat => token(seat) === value);
    if (!seat) throw new LiRAError(401, "UNAUTHENTICATED");
    return seat;
  } },
  printer: { async pdf(report: PrintDocument) {
    if (!beforePrint) return printer.pdf(report);
    await beforePrint();
    return Buffer.from("%PDF-1.4 synthetic test printer");
  } },
});

type Group = "Decision" | "History and access" | "Release" | "PDF";
type Packet = Static<typeof packet>;
const grades: { id: string; group: Group; scenario: string; expected: unknown; actual: unknown; pass: boolean; elapsedMs: number }[] = [];
let keySequence = 0;
async function grade(group: Group, scenario: string, expected: unknown, run: (id: string) => Promise<unknown>) {
  const id = "REC-" + String(grades.length + 1).padStart(2, "0");
  now = start;
  const clock = performance.now();
  let actual: unknown;
  let pass = false;
  try {
    actual = await run(id);
    assert.deepEqual(actual, expected);
    pass = true;
  } catch (error) {
    if (actual === undefined) actual = { error: String(error) };
  } finally {
    beforePrint = undefined;
    config.reports = true;
  }
  grades.push({ id, group, scenario, expected, actual, pass, elapsedMs: Math.round(performance.now() - clock) });
}

function send(seat: Seat, url: string, method: "GET" | "POST" | "PATCH" = "GET", payload?: object, version?: number, key?: string) {
  return app.inject({ method, url, payload, headers: {
    authorization: "Bearer " + token(seat),
    ...(method !== "GET" ? { "idempotency-key": key ?? "record-run-" + ++keySequence } : {}),
    ...(version === undefined ? {} : { "if-match": '"v' + version + '"' }),
  } });
}
type Response = Awaited<ReturnType<typeof send>>;
function ok<T>(result: Response, status = 200) {
  assert.equal(result.statusCode, status, result.body);
  return result.json<T>();
}
const outcome = (result: Response) => ({ status: result.statusCode, code: result.statusCode >= 400 ? result.json().error.code : null });
const kindOf = { inherit: ["RTC", "MUTATION", "RELATIONSHIP"], sell: ["RTC", "DEED", "ENCUMBRANCE", "SKETCH"], borrow: ["RTC", "ENCUMBRANCE"] } as const;
const questions = { inherit: "ASK_REVENUE_REQUIREMENTS", sell: "ASK_SURVEY_REQUIREMENTS", borrow: "ASK_LENDER_REQUIREMENTS" } as const;
const source = (id: string, kind: Source["kind"]): Source => ({
  id, kind, issuer: "Fictional Record Desk", reference: id, issuedOn: "2026-12-08", dateText: "2026-12-08", version: "1",
  pages: 1, observedAt: start, checkedAt: start, assurance: "FIXTURE_ONLY", custody: "STRUCTURED_ONLY",
});
async function stage(id: string, goal: Goal = "sell") {
  const sources = kindOf[goal].map((kind: Source["kind"]) => source(kind.toLowerCase(), kind));
  const facts = [
    reviewFact({ state: "CONFIRMED_FROM_SOURCE", fieldCode: "PARCEL", original: "42/2", pointer: { sourceId: "rtc", pageIndex: 0, field: "parcel" } }, "reviewer", "parcel", start),
    reviewFact({ state: "CONFIRMED_FROM_SOURCE", fieldCode: "EXTENT", original: "1 acre 20 guntas", pointer: { sourceId: "rtc", pageIndex: 0, field: "extent" } }, "reviewer", "extent", start),
  ];
  if (goal === "inherit") {
    facts.push(reviewFact({ state: "CONFIRMED_FROM_SOURCE", fieldCode: "PARCEL", original: "42/2A",
      pointer: { sourceId: "mutation", pageIndex: 0, field: "parcel" } }, "reviewer", "mutation-parcel", start));
    facts.push(reviewFact({ state: "CONFIRMED_FROM_SOURCE", fieldCode: "HOLDER", original: "Hidden Example Holder",
      pointer: { sourceId: "rtc", pageIndex: 0, field: "holder" } }, "reviewer", "holder", start));
  }
  const comparables = goal === "borrow" ? [98, 100, 104, 108, 112].map((rate, i): Comparable => {
    const id = "comp-" + i;
    sources.push(source(id, "SALE_COMPARABLE"));
    return { id, sourceId: id, locality: "ka-demo", landType: "AGRICULTURAL", transactionRef: id, group: "group-" + i % 2,
      completedOn: "2026-12-08", considerationPaise: String(rate * 1_000_000), extent: "1 acre",
      saleKind: "COMPLETED", related: false, state: "INCLUDED", reason: "SYNTHETIC" };
  }) : [];
  const path = casePath(org, id);
  const url = "/v1/" + path;
  const record: CaseRecord = { id, assigned: ["operator", "reviewer"], stage: "EVIDENCE_REVIEW", version: 1,
    revision: 1, material: { input: { goal, locale: goal === "inherit" ? "kn" : "en", locality: "ka-demo",
      purpose: "ADVICE_AND_SANDBOX", consentVersion: "simulation-v1", ...(goal === "borrow" ? { lenderCode: "DEMO-COOP" } : {}) },
      sources, facts, comparables, packVersion: pack.version, valuationId: null }, createdAt: now, updatedAt: now, legalHold: false };
  await store.transaction(async tx => tx.put(path, record));
  if (goal === "borrow") ok(await send("reviewer", url + "/price-range/evaluate", "POST", {}, 1), 201);
  return { path, url, goal };
}
type Case = Awaited<ReturnType<typeof stage>>;
const version = async (row: Case) => ok<{ version: number }>(await send("operator", row.url)).version;
const draft = async (row: Case, audience = "APPLICANT_PRINT", expiresMinutes?: number) =>
  ok<Proposal>(await send("operator", row.url + "/proposals", "POST", {
    kind: "ISSUE_PACKET", audience, questionCode: questions[row.goal], expiresMinutes,
  }, await version(row)), 201);
const decide = (row: Case, proposal: Proposal, body: object = {}, key?: string, seat: Seat = "reviewer") =>
  send(seat, row.url + "/proposals/" + proposal.id + "/decision", "POST", { approve: true, digest: proposal.digest, ...body }, undefined, key);
const issue = (row: Case, proposal: Proposal, key?: string) =>
  send("reviewer", row.url + "/packets", "POST", { approvalId: proposal.id }, undefined, key);
const history = async (row: Case, seat: Seat = "reviewer", query = "") =>
  ok<Static<typeof caseRecords>>(await send(seat, row.url + "/records" + query));
const readPacket = (row: Case, proposal: Proposal, seat: Seat = "reviewer", suffix = "") =>
  send(seat, row.url + "/packets/" + proposal.id + suffix);
const ready = async (id: string, goal: Goal = "sell", audience = "APPLICANT_PRINT", release = true) => {
  const row = await stage(id, goal);
  const proposal = await draft(row, audience);
  ok(await decide(row, proposal));
  if (release) ok(await issue(row, proposal), 201);
  return { row, proposal };
};
const change = async (row: Case) => ok(await send("operator", row.url, "PATCH", { locale: "kn" }, await version(row)));

async function pdfCheck(result: Response) {
  assert.equal(result.statusCode, 200, result.body);
  const temp = await mkdtemp(join(tmpdir(), "lira-record-benchmark-"));
  try {
    const file = join(temp, "report.pdf");
    await writeFile(file, result.rawPayload);
    const { stdout: info } = await pdfTool("pdfinfo", [file]);
    const { stdout: text } = await pdfTool("pdftotext", ["-layout", "-enc", "UTF-8", file, "-"]);
    const sha = createHash("sha256").update(result.rawPayload).digest("hex");
    return { text: text.replace(/\s+/g, " "), a4: /\(A4\)/.test(info),
      onePage: /Pages:\s+1\b/.test(info), tagged: /Tagged:\s+yes/.test(info), byteChecksum: result.headers["x-content-sha256"] === sha };
  } finally { await rm(temp, { recursive: true, force: true }); }
}

try {
  await grade("Decision", "Explicit approval preserves reason, revision and exact digest", { decision: "APPROVED", reason: "EVIDENCE_REVIEWED", exact: true }, async id => {
    const row = await stage(id);
    const proposal = await draft(row);
    ok(await decide(row, proposal, { reason: "EVIDENCE_REVIEWED" }));
    const item = (await history(row)).items[0]!;
    return { decision: item.decision, reason: item.decisionReason, exact: item.reviewedDigest === proposal.digest && item.revision === proposal.revision };
  });
  await grade("Decision", "Legacy caller may omit a reason", "SCOPE_REVIEWED", async id => {
    const { row } = await ready(id, "sell", "APPLICANT_PRINT", false);
    return (await history(row)).items[0]?.decisionReason;
  });
  await grade("Decision", "Declined proposal records a reason and cannot issue", { reason: "EVIDENCE_INCOMPLETE", code: "APPROVAL_SCOPE_MISMATCH" }, async id => {
    const row = await stage(id);
    const proposal = await draft(row);
    ok(await decide(row, proposal, { approve: false, reason: "EVIDENCE_INCOMPLETE" }));
    return { reason: (await history(row)).items[0]?.decisionReason, code: outcome(await issue(row, proposal)).code };
  });
  await grade("Decision", "A rejection reason cannot be used to approve", { status: 422, code: "DECISION_REASON_MISMATCH" }, async id => {
    const row = await stage(id);
    return outcome(await decide(row, await draft(row), { reason: "OUTSIDE_SCOPE" }));
  });
  await grade("Decision", "Proposer cannot also review", 403, async id => {
    const row = await stage(id);
    return (await decide(row, await draft(row), {}, undefined, "operator")).statusCode;
  });
  await grade("Decision", "Different digest leaves proposal pending", { code: "PROPOSAL_DIGEST_MISMATCH", state: "PENDING" }, async id => {
    const row = await stage(id);
    const result = await decide(row, await draft(row), { digest: "0".repeat(64) });
    return { code: outcome(result).code, state: (await history(row)).items[0]?.decision };
  });
  await grade("Decision", "Retrying the same review records one approval", { same: true, count: 1 }, async id => {
    const row = await stage(id);
    const proposal = await draft(row);
    const first = ok(await decide(row, proposal, {}, "same-decision"));
    const second = ok(await decide(row, proposal, {}, "same-decision"));
    return { same: JSON.stringify(first) === JSON.stringify(second), count: (await store.list(row.path + "/approvals", { limit: 10 })).length };
  });
  await grade("Decision", "Reused review key cannot change the reason", "IDEMPOTENCY_MISMATCH", async id => {
    const row = await stage(id);
    const proposal = await draft(row);
    ok(await decide(row, proposal, {}, "review-unchanged"));
    return outcome(await decide(row, proposal, { reason: "EVIDENCE_REVIEWED" }, "review-unchanged")).code;
  });
  await grade("Decision", "A second decision with a fresh key cannot replace the first", "PROPOSAL_ALREADY_DECIDED", async id => {
    const { row, proposal } = await ready(id, "sell", "APPLICANT_PRINT", false);
    return outcome(await decide(row, proposal, { approve: false })).code;
  });

  await grade("History and access", "Discovered packet hash matches snapshot and local receipt stays separate",
    { available: true, matching: true, receipt: "LOCAL_DESK_RECEIPT" }, async id => {
      const { row, proposal } = await ready(id);
      const item = (await history(row)).items[0]!;
      const saved = ok<Packet>(await readPacket(row, proposal));
      return { available: item.packet?.status === "AVAILABLE", matching: item.packet?.contentHash === saved.contentHash && item.revision === saved.projection.revision,
        receipt: saved.localReceipt.kind };
    });
  await grade("History and access", "Older stored approval remains readable without a reason", { reason: null, decision: "APPROVED", exact: true }, async id => {
    const { row, proposal } = await ready(id, "sell", "APPLICANT_PRINT", false);
    const key = row.path + "/approvals/" + proposal.id;
    await store.transaction(async tx => {
      const saved = (await tx.get<Record<string, unknown>>(key))!;
      delete saved.reason;
      tx.put(key, saved);
    });
    const item = (await history(row)).items[0]!;
    return { reason: item.decisionReason, decision: item.decision, exact: item.reviewedDigest === proposal.digest };
  });
  await grade("History and access", "Pagination preserves proposals sharing a timestamp", { distinct: 3, seenAll: true }, async id => {
    const row = await stage(id);
    const expected = new Set([(await draft(row)).id, (await draft(row)).id, (await draft(row)).id]);
    const seen = new Set<string>();
    let cursor: string | null = null;
    for (let i = 0; i < 3; i++) {
      const page = await history(row, "reviewer", "?limit=1" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""));
      for (const item of page.items) seen.add(item.id);
      cursor = page.cursor;
    }
    return { distinct: seen.size, seenAll: [...expected].every(id => seen.has(id)) && cursor === null };
  });
  await grade("History and access", "Another assigned case cannot reuse a cursor", 400, async id => {
    const row = await stage(id);
    const other = await stage(id + "-other");
    await draft(row);
    await draft(row);
    const page = await history(row, "reviewer", "?limit=1");
    assert(page.cursor);
    return (await send("reviewer", other.url + "/records?cursor=" + encodeURIComponent(page.cursor))).statusCode;
  });
  await grade("History and access", "Operator sees the review decision without restricted packet bytes", { packet: null, pdf: 404 }, async id => {
    const { row, proposal } = await ready(id, "sell", "STAFF_REVIEW");
    return { packet: (await history(row, "operator")).items[0]?.packet, pdf: (await readPacket(row, proposal, "operator", "/pdf")).statusCode };
  });
  await grade("History and access", "Active unassigned reviewer cannot read a valid issued packet", { history: 404, packet: 404 }, async id => {
    const { row, proposal } = await ready(id);
    return { history: (await send("outsider", row.url + "/records")).statusCode, packet: (await readPacket(row, proposal, "outsider")).statusCode };
  });
  await grade("History and access", "A material edit preserves history and requires review to retrieve the PDF",
    { historical: true, decision: "APPROVED", packet: "REVIEW_REQUIRED" }, async id => {
      const { row } = await ready(id);
      await change(row);
      const item = (await history(row)).items[0]!;
      return { historical: item.historical, decision: item.decision, packet: item.packet?.status };
    });
  await grade("History and access", "Pending proposal has no issued packet or reviewed digest", { decision: "PENDING", packet: null, reviewed: null }, async id => {
    const row = await stage(id);
    await draft(row);
    const item = (await history(row)).items[0]!;
    return { decision: item.decision, packet: item.packet, reviewed: item.reviewedDigest };
  });

  await grade("Release", "A newer revision blocks first issue under old approval", "APPROVAL_REVISION_STALE", async id => {
    const { row, proposal } = await ready(id, "sell", "APPLICANT_PRINT", false);
    await change(row);
    return outcome(await issue(row, proposal)).code;
  });
  await grade("Release", "An approved proposal expires before first issue", "APPROVAL_EXPIRED", async id => {
    const row = await stage(id);
    const proposal = await draft(row, "APPLICANT_PRINT", 1);
    ok(await decide(row, proposal));
    now = "2026-12-09T10:01:00.000Z";
    return outcome(await issue(row, proposal)).code;
  });
  await grade("Release", "Pausing reports blocks initial release", "PACKET_RELEASE_UNAVAILABLE", async id => {
    const { row, proposal } = await ready(id, "sell", "APPLICANT_PRINT", false);
    config.reports = false;
    return outcome(await issue(row, proposal)).code;
  });
  await grade("Release", "Concurrent issuance converges to one packet and one hash", { count: 1, identicalHash: true }, async id => {
    const { row, proposal } = await ready(id, "sell", "APPLICANT_PRINT", false);
    const receipts = await Promise.all([issue(row, proposal, "issue-first"), issue(row, proposal, "issue-second")]);
    const first = ok<{ digest: string }>(receipts[0]!, 201);
    const second = ok<{ digest: string }>(receipts[1]!, 201);
    return { count: (await store.list(row.path + "/packets", { limit: 10 })).length, identicalHash: first.digest === second.digest };
  });
  await grade("Release", "Changing a restored projection without its hash blocks release and history flags review",
    { status: 422, history: "REVIEW_REQUIRED" }, async id => {
      const { row, proposal } = await ready(id);
      const path = row.path + "/packets/" + proposal.id;
      await store.transaction(async tx => {
        const item = (await tx.get<Packet>(path))!;
        tx.put(path, { ...item, projection: { ...item.projection, report: { ...item.projection.report, title: "Restore drift" } } });
      });
      return { status: (await readPacket(row, proposal)).statusCode, history: (await history(row)).items[0]?.packet?.status };
    });
  await grade("Release", "A stored receipt pointing to another packet fails the integrity check", 422, async id => {
    const { row, proposal } = await ready(id);
    const path = row.path + "/packets/" + proposal.id;
    await store.transaction(async tx => {
      const item = (await tx.get<Packet>(path))!;
      tx.put(path, { ...item, localReceipt: { ...item.localReceipt, recordId: "another-packet" } });
    });
    return (await readPacket(row, proposal)).statusCode;
  });
  await grade("Release", "Assignment revoked while printing prevents PDF delivery", 404, async id => {
    const { row, proposal } = await ready(id);
    beforePrint = () => store.transaction(async tx => {
      const record = (await tx.get<CaseRecord>(row.path))!;
      tx.put(row.path, { ...record, assigned: ["operator"] });
    });
    return (await readPacket(row, proposal, "reviewer", "/pdf")).statusCode;
  });

  const printExpected = { a4: true, onePage: true, tagged: true, byteChecksum: true, correctContent: true };
  await grade("PDF", "Kannada inheritance A4 retains the survey question and both visible readings", printExpected, async id => {
    const { row, proposal } = await ready(id, "inherit");
    const { text, ...format } = await pdfCheck(await readPacket(row, proposal, "operator", "/pdf"));
    return { ...format, correctContent: text.includes("ಸರ್ವೇ ಕಚೇರಿ") && text.includes("42/2A") && !text.includes("Hidden Example Holder") };
  });
  await grade("PDF", "Sale A4 keeps the registration question and dated issue footer", printExpected, async id => {
    const { row, proposal } = await ready(id);
    const { text, ...format } = await pdfCheck(await readPacket(row, proposal, "operator", "/pdf"));
    return { ...format, correctContent: text.includes("Registration office") && text.includes("Issued") && text.includes("Sources and dates") };
  });
  await grade("PDF", "Borrowing A4 presents the range, sample count and confidence", printExpected, async id => {
    const { row, proposal } = await ready(id, "borrow");
    const { text, ...format } = await pdfCheck(await readPacket(row, proposal, "operator", "/pdf"));
    return { ...format, correctContent: text.includes("14,70,000") && text.includes("16,80,000") && text.includes("Completed sales and sample dates 5") &&
      text.includes("Evidence confidence LOW") };
  });
  await grade("PDF", "Content drifting during render is detected before PDF delivery", 422, async id => {
    const { row, proposal } = await ready(id);
    const path = row.path + "/packets/" + proposal.id;
    beforePrint = () => store.transaction(async tx => {
      const saved = (await tx.get<Packet>(path))!;
      tx.put(path, { ...saved, projection: { ...saved.projection, report: { ...saved.projection.report, footer: "Changed during render" } } });
    });
    return (await readPacket(row, proposal, "operator", "/pdf")).statusCode;
  });
} finally { await app.close(); }

assert.equal(grades.length, 28);
const passed = grades.filter(row => row.pass).length;
const scores = Object.fromEntries([...new Set(grades.map(row => row.group))].map(group => {
  const rows = grades.filter(row => row.group === group);
  return [group, { passed: rows.filter(row => row.pass).length, total: rows.length }];
}));
const benchmarkHash = createHash("sha256").update(await readFile(new URL(import.meta.url))).digest("hex");
const output = join("artifacts", "benchmark");
await mkdir(output, { recursive: true });
await writeFile(join(output, "record-" + phase + ".json"), JSON.stringify({ benchmarkHash, passed, total: grades.length, scores, grades }, null, 2) + "\n");
console.log(phase + " " + passed + "/" + grades.length);
console.table(scores);
for (const failure of grades.filter(row => !row.pass)) console.log(failure.id, failure.scenario, JSON.stringify(failure.actual));
process.exitCode = passed === grades.length ? 0 : 1;
