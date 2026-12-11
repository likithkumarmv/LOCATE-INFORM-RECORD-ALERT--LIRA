import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Static } from "@sinclair/typebox";
import { demoEmail, demoOrg, demoPassword, type Person } from "../../fixtures/seed.js";
import { syntheticPdf } from "../../fixtures/pdf.js";
import { mutationPhoto } from "../../fixtures/photo.js";
import type { Candidate, Goal, Valuation } from "../../packages/contracts/model.js";
import type { caseRecords, checklistRead, explanationView, packet, timeline } from "../../packages/contracts/schema.js";
import type { Receipt } from "../api/core.js";
import { Client, signIn } from "./client.js";

export const org = "/v1/orgs/" + demoOrg;
export const pathForCase = (id: string) => org + "/cases/" + id;
export const caseVersion = (client: Client, path: string) => client.request<{ version: number; revision: number }>(path);
export async function demoClient(actor: Person) {
  const token = await signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "", demoEmail(actor), demoPassword);
  return new Client(process.env.LIRA_API_URL ?? "http://127.0.0.1:4312", token);
}
export const post = (client: Client, path: string, body: unknown = {}, version?: number, key?: string) =>
  client.request<Receipt>(path, { method: "POST", body, version, key });

export async function runPlan(client: Client, path: string, fixtureId?: string) {
  const { version } = await caseVersion(client, path);
  const accepted = await post(client, path + "/agent-runs", fixtureId ? { fixtureId } : {}, version);
  for (let attempt = 0; attempt < 70; attempt++) {
    const trace = await client.request<{ id: string; state: string; steps: string[]; reason: string; nextActionCode: string;
      provider: string; providerEngine?: string; providerSuggestion?: string }>(path + "/agent-runs/" + accepted.id);
    if (trace.state === "COMPLETED") return trace;
    await delay(200);
  }
  throw new Error("PLAN_STILL_PENDING");
}

async function importDemoSource(operator: Client, path: string, metadata: object, bytes: Uint8Array<ArrayBuffer>, mime: string) {
  const form = new FormData();
  form.set("metadata", JSON.stringify(metadata));
  form.set("file", new Blob([bytes], { type: mime }), "fictional-land-record");
  const submitted = await post(operator, path + "/sources/import", form, (await caseVersion(operator, path)).version);
  for (let index = 0; index < 100; index++) {
    const job = await operator.request<{ status: string; transientCandidates: Candidate[]; error: string | null }>(org + "/jobs/" + submitted.id);
    if (job.status === "COMPLETED") return job.transientCandidates;
    if (job.status === "NEEDS_SOURCE") throw new Error(job.error ?? "IMPORT_NEEDS_SOURCE");
    await delay(300);
  }
  throw new Error("IMPORT_STILL_PENDING");
}

export async function propose(client: Client, reviewer: Client, path: string, kind: "ISSUE_PACKET" | "SANDBOX_QUESTION", goal: Goal, expiresMinutes?: number) {
  const codes = { inherit: "ASK_REVENUE_REQUIREMENTS", sell: "ASK_SURVEY_REQUIREMENTS", borrow: "ASK_LENDER_REQUIREMENTS" };
  const draft = await post(client, path + "/proposals", {
    kind, audience: kind === "ISSUE_PACKET" ? "APPLICANT_PRINT" : "MOCK_OFFICE", questionCode: codes[goal], expiresMinutes,
  }, (await caseVersion(client, path)).version);
  const exact = await reviewer.request<{ digest: string }>(path + "/proposals/" + draft.id);
  assert.equal(draft.digest, exact.digest);
  const decision = await post(reviewer, path + "/proposals/" + draft.id + "/decision", { digest: exact.digest, approve: true, reason: "SCOPE_REVIEWED" });
  assert.equal(decision.status, "APPROVED");
  return decision.approvalId!;
}

export async function runNode(script: string, args: string[], env = process.env) {
  return new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, ["--import", "tsx", script, ...args], { env, stdio: "inherit", windowsHide: true });
    child.once("error", fail);
    child.once("exit", code => code === 0 ? done() : fail(new Error("Child exited with status " + code)));
  });
}

async function prepareFollowUp(operator: Client, reviewer: Client, path: string) {
  const on = async (suffix: string, body: unknown, client = operator) =>
    post(client, path + suffix, body, (await caseVersion(operator, path)).version);
  const notice = await on("/sources/fixture", { fixtureId: "notice-v1" });
  const event = await on("/events/official", { sourceId: notice.id, kind: "NOTICE", disposition: "AVAILABLE", timezone: "Asia/Kolkata" });
  await on("/events/" + event.id + "/verify", { confirmed: true }, reviewer);
  const reminder = await on("/reminders", { dueAt: new Date(Date.now() + 86_400_000).toISOString(), label: "RETURN_TO_DESK" });
  return { eventId: event.id, reminderId: reminder.id };
}

export async function runStory(output: string) {
  const [operator, reviewer] = await Promise.all([demoClient("operator"), demoClient("reviewer")]);
  await mkdir(output, { recursive: true });
  const india = await operator.request<{ jurisdictions: unknown[] }>("/v1/public/jurisdictions");
  assert.equal(india.jurisdictions.length, 36);
  console.log("INDIA · official-source directory for 28 states and 8 union territories");
  const id = (await post(operator, org + "/cases", {
    goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "fixture-consent-v1",
  })).id;
  const inherited = pathForCase(id);
  await post(await demoClient("admin"), inherited + "/assign", { staff: ["demo-operator", "demo-reviewer"] }, 1);
  const metadata = { kind: "RTC", issuer: "Fictional Paper Record Desk", reference: "paper-rtc-v1", version: "1",
    issuedOn: new Date().toISOString().slice(0, 10), dateText: "ಮಾದರಿ ದಾಖಲೆ / " + new Date().toISOString().slice(0, 10) };
  const paper = Buffer.from(syntheticPdf(["PARCEL: 42/2", "EXTENT: 1 acre 20 guntas", "HOLDER: Fictional recorded holder"]));
  const rtc = await importDemoSource(operator, inherited, metadata, new Uint8Array(paper), "application/pdf");
  const mutation = await importDemoSource(operator, inherited, { ...metadata, kind: "MUTATION", reference: "mutation-photo-v1" },
    new Uint8Array(await mutationPhoto()), "image/jpeg");
  await post(reviewer, inherited + "/facts/review", { entries: [...rtc, ...mutation]
    .map(candidate => ({ ...candidate, state: "CONFIRMED_FROM_SOURCE" })) }, (await caseVersion(operator, inherited)).version);
  const inventory = await operator.request<{ items: { source: { kind: string }; reviewedFields: unknown[] }[] }>(inherited + "/sources");
  assert.deepEqual(inventory.items.map(item => item.source.kind), ["RTC", "MUTATION"]);
  assert(inventory.items.every(item => item.reviewedFields.length >= 2));
  const findings = await operator.request<{ items: { reason: string; sources: { original: string }[] }[] }>(inherited + "/findings");
  assert(findings.items.some(item => item.reason === "PARCEL_MISMATCH" && item.sources.map(source => source.original).join("/") === "42/2/42/2A"));
  assert(findings.items.some(item => item.reason === "EXTENT_MISMATCH"));
  const trace = await runPlan(operator, inherited);
  assert(trace.steps.includes("REPLAN_ONCE") && trace.reason === "REVIEW_REQUIRED");
  console.log("PLAN · " + trace.steps.join(" → ") + " · " + trace.reason);
  const inheritedFollowUp = await prepareFollowUp(operator, reviewer, inherited);
  const inheritanceTimeline = await operator.request<Static<typeof timeline>>(inherited + "/timeline");
  assert.equal(inheritanceTimeline.followUp.latestVerifiedSource?.id, inheritedFollowUp.eventId);
  assert.match(inheritanceTimeline.followUp.latestVerifiedSource!.sourceDateText, /[\u0c80-\u0cff]/);
  assert.equal(inheritanceTimeline.followUp.nextReminder?.id, inheritedFollowUp.reminderId);
  console.log("INHERIT · parcel 42/2 / 42/2A and exact extent conflict · dated source update · internal reminder");

  const sell = pathForCase("synthetic-02"), borrow = pathForCase("synthetic-03");
  const saleFollowUp = await prepareFollowUp(operator, reviewer, sell);
  assert.equal((await operator.request<{ readiness: string }>(sell + "/checklist")).readiness, "READY_FOR_TITLE_AND_SURVEY_ENQUIRY");
  const beforeValue = await operator.request<Static<typeof checklistRead>>(borrow + "/checklist");
  assert.equal(beforeValue.readiness, "READY_FOR_LENDER_ENQUIRY");
  assert.equal(beforeValue.borrowingValuation?.status, "NOT_EVALUATED");
  const v = await post(reviewer, borrow + "/price-range/evaluate", {}, (await caseVersion(operator, borrow)).version);
  const value = await operator.request<Valuation>(borrow + "/price-ranges/" + v.id);
  assert(value.status === "RANGE");
  assert.equal(value.minPaise, "147000000");
  assert.equal(value.maxPaise, "168000000");
  const thin = pathForCase("synthetic-15");
  await post(reviewer, thin + "/price-range/evaluate", {}, (await caseVersion(operator, thin)).version);
  const conflict = pathForCase("synthetic-05");
  const [inheritGuide, saleGuide, saleKannada, borrowing, thinBorrowing, stale, noPack] = await Promise.all([
    operator.request<Static<typeof explanationView>>(pathForCase("synthetic-01") + "/explanation?locale=en"),
    operator.request<Static<typeof checklistRead>>(conflict + "/checklist?locale=en"),
    operator.request<Static<typeof explanationView>>(conflict + "/explanation?locale=kn"),
    operator.request<Static<typeof checklistRead>>(borrow + "/checklist?locale=en"),
    operator.request<Static<typeof explanationView>>(thin + "/explanation?locale=en"),
    operator.request<Static<typeof checklistRead>>(pathForCase("synthetic-10") + "/checklist?locale=en"),
    operator.request<Static<typeof checklistRead>>(pathForCase("synthetic-22") + "/checklist?locale=en"),
  ]);
  const inheritedContext = inheritGuide.guidance.inheritance;
  assert(inheritedContext);
  assert.equal(inheritedContext.recordedHolders[0]?.original, "ಮೃತ ಕಾಲ್ಪನಿಕ ಖಾತೆದಾರ");
  assert.equal(inheritedContext.declaredRelationships[0]?.state, "DECLARED_ONLY");
  assert.notEqual(inheritedContext.declaredRelationships[0]?.pointer.sourceId, inheritedContext.recordedHolders[0]?.pointer.sourceId);
  assert.equal(inheritGuide.guidance.actions[0]?.code, "UNKNOWN_HEIRS_REMAIN_UNRESOLVED");
  assert.equal(saleGuide.guidance.actions[0]?.desk, "SURVEY");
  assert.deepEqual([...new Set(saleGuide.guidance.actions[0]?.readings.map(reading => reading.original))], ["42/2", "42/2A"]);
  assert.deepEqual(saleGuide.guidance.actions.map(action => [action.code, action.desk, action.evidence, action.readings]),
    saleKannada.guidance.actions.map(action => [action.code, action.desk, action.evidence, action.readings]));
  assert.match(saleKannada.guidance.actions[0]!.question, /[\u0c80-\u0cff]/);
  assert.equal(stale.guidance.actions[0]?.evidence[0]?.freshness, "STALE");
  assert.equal(stale.guidance.actions.find(action => action.code === "SOURCE_MUTATION")?.state, "MISSING");
  assert.equal(noPack.guidance.actions[0]?.code, "PACK_UNAVAILABLE");
  assert.equal(borrowing.guidance.actions[0]?.desk, "LENDER");
  assert.equal(borrowing.readiness, thinBorrowing.readiness);
  assert.deepEqual(borrowing.borrowingValuation?.result, value);
  const abstention = thinBorrowing.borrowingValuation;
  assert(abstention?.status === "EVALUATED" && abstention.result.status === "ABSTAINED");
  assert.equal(abstention.result.reason, "THIN_SAMPLE");
  assert(!("minPaise" in abstention.result) && !("maxPaise" in abstention.result));
  assert.match(abstention.advice!.question, /appraisal/);
  await writeFile(join(output, "inform.json"), JSON.stringify({ inheritance: inheritGuide.guidance, sale: saleGuide.guidance,
    saleKannada: saleKannada.guidance, borrowing: borrowing.guidance, range: borrowing.borrowingValuation,
    thinSample: abstention, staleSource: stale.guidance, closedPack: noPack.guidance }, null, 2) + "\n");
  console.log("INFORM · inheritance, sale conflict, lender enquiry, thin-sample abstention and stale-source guidance verified");
  console.log("SELL · title and survey enquiry · BORROW · INR 14.7–16.8 lakh LOW · enquiry only");
  const refs = [];
  const recordProof = [];
  for (const [goal, path] of [["inherit", inherited], ["sell", sell], ["borrow", borrow]] as const) {
    const approvalId = await propose(operator, reviewer, path, "ISSUE_PACKET", goal);
    await post(reviewer, path + "/packets", { approvalId });
    const history = await reviewer.request<Static<typeof caseRecords>>(path + "/records");
    const issued = history.items.find(item => item.id === approvalId);
    assert(issued?.packet && issued.reviewedDigest);
    assert.equal(issued.decision, "APPROVED");
    assert.equal(issued.decisionReason, "SCOPE_REVIEWED");
    assert.equal(issued.packet.status, "AVAILABLE");
    const saved = await operator.request<Static<typeof packet>>(path + "/packets/" + issued.packet.id);
    assert.equal(saved.projection.kind, "ADVISORY_PACKET");
    assert.equal(saved.projection.revision, issued.revision);
    assert.equal(saved.contentHash, issued.packet.contentHash);
    assert.equal(saved.localReceipt.kind, "LOCAL_DESK_RECEIPT");
    assert(saved.projection.nextStep?.question.endsWith("?"));
    const file = await operator.request<Buffer>(path + "/packets/" + issued.packet.id + "/pdf", { binary: true });
    assert.equal(file.subarray(0, 5).toString(), "%PDF-");
    await writeFile(join(output, goal + ".pdf"), file);
    refs.push({ goal, caseId: path.split("/").at(-1), packetId: approvalId });
    recordProof.push({ goal, caseId: path.split("/").at(-1), review: issued,
      nextStep: saved.projection.nextStep, receiptKind: saved.localReceipt.kind });
  }
  await writeFile(join(output, "record.json"), JSON.stringify(recordProof, null, 2) + "\n");
  console.log("RECORD · recovered three reviewed revisions and retrieved their matching packets");
  const actionId = await propose(operator, reviewer, sell, "SANDBOX_QUESTION", "sell");
  await post(reviewer, sell + "/approved-actions/" + actionId + "/enqueue", {}, undefined, "desk-durable-replay");
  const before = (await operator.request<Static<typeof timeline>>(sell + "/timeline?limit=1")).followUp;
  assert.equal(before.latestSandboxHandoff?.status, "QUEUED");
  assert.equal(before.latestSandboxHandoff?.receipt, null);
  await runNode("apps/mock-office/main.ts", ["--once", "--demo"]);
  const sandbox = await operator.request<{ status: string; receipt: { receiptKey: string; kind: string } }>(sell + "/actions/" + actionId);
  assert.equal(sandbox.status, "ACKED_SANDBOX");
  assert.equal(sandbox.receipt.kind, "SANDBOX_ACKNOWLEDGEMENT");
  const after = (await operator.request<Static<typeof timeline>>(sell + "/timeline?limit=1")).followUp;
  assert.equal(after.nextReminder?.id, saleFollowUp.reminderId);
  assert.equal(after.latestVerifiedSource?.id, saleFollowUp.eventId);
  assert.equal(after.latestVerifiedSource?.evidence, "FIXTURE_ONLY");
  assert.equal(after.latestSandboxHandoff?.id, actionId);
  assert.equal(after.latestSandboxHandoff?.receipt?.kind, "SANDBOX_ACKNOWLEDGEMENT");
  await writeFile(join(output, "alert.json"), JSON.stringify({ caseId: "synthetic-02", before, after }, null, 2) + "\n");
  await writeFile(join(output, "reference.json"), JSON.stringify({ packets: refs, inheritanceRunId: trace.id, sandboxCaseId: "synthetic-02",
    actionId, receiptKey: sandbox.receipt.receiptKey, followUp: after }, null, 2) + "\n");
  console.log("ALERT · one read recovered the reminder, reviewed source and sandbox acknowledgement");
  console.log("Advisory packets, local receipt and independent sandbox receipt verified. Proof saved to " + output);
}

