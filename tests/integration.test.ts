import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { deleteApp } from "firebase-admin/app";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { expectedReceipt } from "../apps/api/effects.js";
import { signIn } from "../apps/desk-cli/client.js";
import type { CaseRecord } from "../packages/contracts/model.js";
import { firebaseServices } from "../packages/firebase/admin.js";
import { demoActors, demoEmail, demoOrg, demoPassword, type Person } from "../fixtures/seed.js";

const org = "/v1/orgs/" + demoOrg;
const firestoreOrg = "orgs/" + demoOrg;
const wall = new Date();
const prefix = (id: string) => org + "/cases/" + id;

test("Firebase integration with real Auth and Firestore emulators", async t => {
  const config = loadConfig();
  const service = firebaseServices(config.projectId, true);
  let millis = wall.getTime();
  let app = await buildApp({ config, store: service.store, auth: service.tokenAuth, clock: () => new Date(millis).toISOString() });
  const tokens = Object.fromEntries(await Promise.all((Object.keys(demoActors) as Person[]).map(async actor =>
    [actor, await signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST!, demoEmail(actor), demoPassword)]))) as Record<Person, string>;
  const call = async (seat: Person, url: string, method: "GET" | "POST" | "PATCH" = "GET", body?: unknown, version?: number, key = randomUUID() as string) =>
    app.inject({ method, url, headers: { authorization: "Bearer " + tokens[seat],
      ...(method !== "GET" ? { "idempotency-key": key, "content-type": "application/json" } : {}),
      ...(version ? { "if-match": '"v' + version + '"' } : {}),
    }, ...(body === undefined ? {} : { payload: JSON.stringify(body) }) });
  const pass = (response: Awaited<ReturnType<typeof call>>, code = 200) => {
    assert.equal(response.statusCode, code, response.body);
    return response.json();
  };
  const version = async (url: string) => pass(await call("operator", url)).version as number;
  const approval = async (url: string, questionCode = "ASK_SURVEY_REQUIREMENTS", expiresMinutes?: number) => {
    const proposal = pass(await call("operator", url + "/proposals", "POST",
      { kind: "SANDBOX_QUESTION", audience: "MOCK_OFFICE", questionCode, expiresMinutes }, await version(url)), 201);
    const path = url + "/proposals/" + proposal.id + "/decision";
    assert.equal((await call("operator", path, "POST", { approve: true, digest: proposal.digest })).statusCode, 403);
    assert.equal((await call("reviewer", path, "POST", { approve: true, digest: "0".repeat(64) })).statusCode, 409);
    return pass(await call("reviewer", path, "POST", { approve: true, digest: proposal.digest })).approvalId as string;
  };

  try {
    await t.test("T06/T10/B01/B02 assignment, real Auth revocation and concurrency", async () => {
      const url = prefix("synthetic-01");
      assert.equal((await call("receiver", url)).statusCode, 403);
      assert.equal((await call("outside", url)).statusCode, 404);
      assert.equal((await call("revoked", url)).statusCode, 404);
      assert.equal((await call("outside", org + "/cases")).statusCode, 404);
      assert.equal((await call("operator", org + "/members/demo-operator", "PATCH", { active: true, role: "ADMIN" })).statusCode, 403);
      assert.equal((await call("admin", org + "/members/demo-admin", "PATCH", { active: true, role: "ADMIN" })).statusCode, 403);
      const header = { authorization: "Bearer " + tokens.operator };
      const claims = tokens.operator.split(".");
      const payload = { ...JSON.parse(Buffer.from(claims[1]!, "base64url").toString()), aud: "demo-foreign" };
      assert.equal((await app.inject({ url, headers: { authorization: "Bearer " + claims[0] + "." +
        Buffer.from(JSON.stringify(payload)).toString("base64url") + "." + claims[2] } })).statusCode, 401);
      const result = await Promise.all([call("operator", url, "PATCH", { locale: "en" }, 1), call("operator", url, "PATCH", { locale: "kn" }, 1)]);
      assert.deepEqual(result.map(item => item.statusCode).sort(), [200, 412]);
      const assigned = await call("admin", url + "/assign", "POST", { staff: ["demo-operator", "demo-reviewer"] }, 2);
      pass(assigned);
      const key = "identity-replay-original";
      pass(await call("operator", url, "PATCH", { locale: "kn" }, 3, key));
      pass(await call("admin", url + "/assign", "POST", { staff: ["demo-reviewer"] }, 4));
      assert.equal((await call("operator", url, "PATCH", { locale: "kn" }, 3, key)).statusCode, 404);
      await service.auth.updateUser("demo-operator", { disabled: true });
      assert.equal((await app.inject({ url: prefix("synthetic-02"), headers: header })).statusCode, 401);
      await service.auth.updateUser("demo-operator", { disabled: false });
    });

    await t.test("T07/T08/T09/T17/B03/B06/B08 durable duplicate enqueue, process re-open and atomic receiver ack", async () => {
      const url = prefix("synthetic-02");
      const id = await approval(url);
      const enqueue = url + "/approved-actions/" + id + "/enqueue";
      const simulatedLostResponse = await call("reviewer", enqueue, "POST", {}, undefined, "same-effect-key");
      assert.equal(simulatedLostResponse.statusCode, 202);
      await app.close();
      app = await buildApp({ config, store: service.store, auth: service.tokenAuth, clock: () => new Date(millis).toISOString() });
      const both = await Promise.all([call("reviewer", enqueue, "POST", {}, undefined, "same-effect-key"),
        call("reviewer", enqueue, "POST", {}, undefined, "different-effect-key")]);
      assert(both.every(row => row.statusCode === 202 && row.json().id === id));
      const inbox = pass(await call("receiver", org + "/sandbox/inbox")).items;
      assert.equal(inbox.length, 1);
      assert.deepEqual(Object.keys(inbox[0]).sort(), ["actionId", "environment", "expiresAt", "locality", "packVersion", "questionCode", "status"]);
      assert.equal((await call("operator", org + "/sandbox/inbox")).statusCode, 403);
      const path = org + "/sandbox/inbox/" + id + "/ack";
      const key = expectedReceipt(id);
      const acks = await Promise.all([call("receiver", path, "POST", { receiptKey: key }, undefined, "receipt-retry-a"),
        call("receiver", path, "POST", { receiptKey: key }, undefined, "receipt-retry-b")]);
      assert(acks.every(row => row.statusCode === 200 && row.json().receiptKey === key));
      assert.equal((await call("receiver", path, "POST", { receiptKey: "changed-receipt-key" }, undefined, "receipt-retry-a")).statusCode, 409);
      assert.equal((await call("receiver", path, "POST", { receiptKey: "changed-receipt-key" })).statusCode, 409);
      assert.equal(pass(await call("operator", url + "/actions/" + id)).receipt.kind, "SANDBOX_ACKNOWLEDGEMENT");
      const recorded = pass(await call("operator", url + "/records")).items.find((item: { id: string }) => item.id === id);
      assert.equal(recorded.packet, null);
      assert.equal(recorded.sandbox.environment, "SANDBOX");
      assert.equal(recorded.sandbox.storedStatus, "ACKED_SANDBOX");
      assert(recorded.sandbox.receivedAt);
      assert.equal((await service.store.list(firestoreOrg + "/sandboxInbox", { limit: 20 })).length, 1);
      assert.equal((await service.store.list(firestoreOrg + "/sandboxReceipts", { limit: 20 })).length, 1);
      const expiring = await approval(url, undefined, 1);
      pass(await call("reviewer", url + "/approved-actions/" + expiring + "/enqueue", "POST", {}), 202);
      millis += 61_000;
      const expired = pass(await call("receiver", org + "/sandbox/inbox/" + expiring + "/ack", "POST", { receiptKey: expectedReceipt(expiring) }));
      assert.equal(expired.status, "EXPIRED");
      const stale = await approval(url);
      pass(await call("reviewer", url + "/approved-actions/" + stale + "/enqueue", "POST", {}), 202);
      pass(await call("operator", url, "PATCH", { locale: "kn" }, await version(url)));
      const blocked = pass(await call("receiver", org + "/sandbox/inbox/" + stale + "/ack", "POST", { receiptKey: expectedReceipt(stale) }));
      assert.equal(blocked.status, "NEEDS_REVIEW");
      assert.equal(pass(await call("operator", url + "/actions/" + id)).receipt.receiptKey, key);
    });

    await t.test("Record history keeps the reviewed revision and hides restricted packet content", async () => {
      const url = prefix("synthetic-14");
      const proposals = url + "/proposals";
      const createPacket = async (audience: string) => {
        const revisionProposal = pass(await call("operator", proposals, "POST",
          { kind: "ISSUE_PACKET", audience, questionCode: "ASK_SURVEY_REQUIREMENTS" }, await version(url)), 201);
        const staged = pass(await call("reviewer", url + "/records")).items.find((item: { id: string }) => item.id === revisionProposal.id);
        assert.equal(staged.decision, "PENDING");
        assert.equal(staged.decisionReason, null);
        const decision = proposals + "/" + revisionProposal.id + "/decision";
        const wrongReason = await call("reviewer", decision, "POST", { approve: true, digest: revisionProposal.digest, reason: "OUTSIDE_SCOPE" });
        assert.equal(wrongReason.statusCode, 422);
        assert.equal(wrongReason.json().error.code, "DECISION_REASON_MISMATCH");
        pass(await call("reviewer", decision, "POST", { approve: true, digest: revisionProposal.digest, reason: "EVIDENCE_REVIEWED" }));
        return revisionProposal;
      };
      const staff = await createPacket("STAFF_REVIEW");
      pass(await call("reviewer", url + "/packets", "POST", { approvalId: staff.id }), 201);
      assert.equal(pass(await call("reviewer", url + "/records")).items[0].packet.status, "AVAILABLE");
      assert.equal(pass(await call("operator", url + "/records")).items[0].packet, null);
      assert.equal((await call("operator", url + "/packets/" + staff.id + "/pdf")).statusCode, 404);
      assert.equal((await call("outside", url + "/records")).statusCode, 404);
      assert.equal((await call("outside", url + "/packets/" + staff.id)).statusCode, 404);
      assert.equal((await call("outside", url + "/packets/" + staff.id + "/pdf")).statusCode, 404);
      const applicant = await createPacket("APPLICANT_PRINT");
      const first = pass(await call("reviewer", url + "/records?limit=1"));
      assert.equal(first.items.length, 1);
      assert(first.cursor);
      const nextUrl = url + "/records?limit=1&cursor=" + encodeURIComponent(first.cursor);
      const next = pass(await call("reviewer", nextUrl));
      assert.deepEqual([first.items[0].id, next.items[0].id].sort(), [staff.id, applicant.id].sort());
      assert.equal((await call("operator", nextUrl)).statusCode, 400);
      pass(await call("reviewer", url + "/facts/review", "POST", { entries: [{ fieldCode: "PARCEL", original: "42/2A",
        pointer: { sourceId: "synthetic-14-deed-v1", pageIndex: 0, field: "survey-number" }, state: "CONFIRMED_FROM_SOURCE" }] }, await version(url)));
      await app.close();
      app = await buildApp({ config, store: service.store, auth: service.tokenAuth, clock: () => new Date(millis).toISOString() });
      const historical = pass(await call("reviewer", url + "/records")).items.find((item: { id: string }) => item.id === staff.id);
      assert.equal(historical.revision, staff.revision);
      assert.equal(historical.historical, true);
      assert.equal(historical.decision, "APPROVED");
      assert.equal(historical.decisionReason, "EVIDENCE_REVIEWED");
      assert.equal(historical.reviewedDigest, staff.digest);
      assert.equal(historical.packet.status, "REVIEW_REQUIRED");
      const blocked = await call("reviewer", url + "/packets", "POST", { approvalId: applicant.id });
      assert.equal(blocked.statusCode, 422);
      assert.equal(blocked.json().error.code, "APPROVAL_REVISION_STALE");
      assert.equal((await call("reviewer", url + "/packets/" + staff.id + "/pdf")).statusCode, 422);
      const rejected = pass(await call("operator", proposals, "POST", {
        kind: "ISSUE_PACKET", audience: "APPLICANT_PRINT", questionCode: "ASK_SURVEY_REQUIREMENTS",
      }, await version(url)), 201);
      pass(await call("reviewer", proposals + "/" + rejected.id + "/decision", "POST", {
        approve: false, digest: rejected.digest, reason: "EVIDENCE_INCOMPLETE",
      }));
      const decline = pass(await call("reviewer", url + "/records")).items.find((item: { id: string }) => item.id === rejected.id);
      assert.equal(decline.decision, "REJECTED");
      assert.equal(decline.decisionReason, "EVIDENCE_INCOMPLETE");
      assert.equal(decline.reviewedDigest, rejected.digest);
      assert.equal(decline.packet, null);
      assert.equal((await call("reviewer", url + "/packets", "POST", { approvalId: rejected.id })).statusCode, 422);
    });

    await t.test("A range aging out between review and release stops issuance and reprint", async () => {
      const saved = millis;
      try {
        millis = Date.parse(wall.toISOString().slice(0, 10) + "T23:59:30.000Z");
        const id = "synthetic-03";
        const url = prefix(id);
        const path = firestoreOrg + "/cases/" + id;
        const nearExpiry = new Date(millis - 180 * 86_400_000).toISOString().slice(0, 10);
        await service.store.transaction(async tx => {
          const row = (await tx.get<CaseRecord>(path))!;
          tx.put(path, { ...row, material: { ...row.material,
            sources: row.material.sources.map(source => source.kind === "RTC" ? { ...source, issuedOn: nearExpiry, dateText: nearExpiry } : source) } });
        });
        const evaluation = pass(await call("reviewer", url + "/price-range/evaluate", "POST", {}, await version(url)), 201);
        assert.equal(evaluation.status, "RANGE");
        const draft = async () => pass(await call("operator", url + "/proposals", "POST", {
          kind: "ISSUE_PACKET", audience: "APPLICANT_PRINT", questionCode: "ASK_LENDER_REQUIREMENTS",
        }, await version(url)), 201);
        const approve = async (proposal: { id: string; digest: string }) => pass(await call("reviewer",
          url + "/proposals/" + proposal.id + "/decision", "POST", { approve: true, digest: proposal.digest }));
        const first = await draft();
        await approve(first);
        pass(await call("reviewer", url + "/packets", "POST", { approvalId: first.id }), 201);
        const second = await draft();
        await approve(second);
        millis += 60_000;
        const blocked = await call("reviewer", url + "/packets", "POST", { approvalId: second.id });
        assert.equal(blocked.statusCode, 422);
        assert.equal(blocked.json().error.code, "VALUATION_RECHECK_REQUIRED");
        assert.equal((await call("reviewer", url + "/packets/" + first.id + "/pdf")).statusCode, 422);
        assert.equal(pass(await call("operator", url + "/checklist")).borrowingValuation.status, "RECHECK_REQUIRED");
        const refreshed = await draft();
        assert.equal(pass(await call("operator", url + "/proposals/" + refreshed.id)).projection.valuation, null);
      } finally { millis = saved; }
    });

    await t.test("An unresolved reviewed reading cannot enter the sandbox workflow", async () => {
      const url = prefix("synthetic-25");
      const review = pass(await call("reviewer", url + "/facts/review", "POST", { entries: [{ fieldCode: "EXTENT", original: "2 bigha",
        state: "CONFIRMED_FROM_SOURCE", pointer: { sourceId: "synthetic-25-rtc-deceased-holder-v1", pageIndex: 0, field: "extent" } }] }, await version(url)));
      const blocked = await call("operator", url + "/proposals", "POST", {
        kind: "SANDBOX_QUESTION", audience: "MOCK_OFFICE", questionCode: "ASK_REVENUE_REQUIREMENTS",
      }, review.version);
      assert.equal(blocked.statusCode, 422);
      assert.equal(blocked.json().error.code, "SOURCE_REVIEW_REQUIRED");
    });

    await t.test("T04/T05/T16 policy freshness, assigned evidence pointers and verified dates", async () => {
      const url = prefix("synthetic-08");
      const added = pass(await call("operator", url + "/sources/fixture", "POST", { fixtureId: "notice-v1" }, 1), 201);
      const evidence = { entries: [{ fieldCode: "PARCEL", original: "42/2", pointer: { sourceId: added.id, pageIndex: 8, field: "parcel" }, state: "CONFIRMED_FROM_SOURCE" }] };
      assert.equal((await call("reviewer", url + "/facts/review", "POST", evidence, added.version)).statusCode, 422);
      assert.equal((await call("operator", url + "/facts/review", "POST", evidence, added.version)).statusCode, 403);
      const input = { sourceId: added.id, kind: "NOTICE", disposition: "CONFLICT", timezone: "Asia/Kolkata" };
      const event = pass(await call("operator", url + "/events/official", "POST", input, added.version), 201);
      assert.equal(pass(await call("operator", url + "/events/official", "POST", input, added.version), 201).id, event.id);
      pass(await call("reviewer", url + "/events/" + event.id + "/verify", "POST", { confirmed: true }, added.version));
      const row = pass(await call("operator", url + "/alerts")).items.find((item: { id: string }) => item.id === event.id);
      assert.equal(row.availability, "CONFLICT");
      assert.match(row.sourceDateText, /ಡಿಸೆಂಬರ್/);
      assert.equal(row.timezone, "Asia/Kolkata");
      assert(!("officialDeadline" in row));
      const stale = pass(await call("operator", prefix("synthetic-10") + "/checklist"));
      assert(stale.items.some((item: { state: string }) => item.state === "STALE"));
      assert.equal(pass(await call("operator", prefix("synthetic-22") + "/checklist")).readiness, "QUESTIONS_ONLY");
      assert.equal((await call("operator", prefix("synthetic-17") + "/proposals", "POST", {
        kind: "SANDBOX_QUESTION", audience: "MOCK_OFFICE", questionCode: "ASK_SURVEY_REQUIREMENTS" }, 1)).statusCode, 422);
    });

    await t.test("Alert summary survives restart and keeps source dates, due times and sandbox receipts distinct", async () => {
      const url = prefix("synthetic-20");
      assert.deepEqual(pass(await call("operator", url + "/timeline")).followUp,
        { nextReminder: null, latestVerifiedSource: null, latestSandboxHandoff: null });
      const badDate = (new Date(millis).getUTCFullYear() + 1) + "-02-30T12:00:00.000Z";
      const invalid = await call("operator", url + "/reminders", "POST", { dueAt: badDate, label: "CHECK_STATUS" }, await version(url));
      assert.equal(invalid.statusCode, 422);
      assert.equal(invalid.json().error.code, "INVALID_INTERNAL_DUE_DATE");

      const notice = pass(await call("operator", url + "/sources/fixture", "POST", { fixtureId: "notice-v1" }, await version(url)), 201);
      const noticeInput = { sourceId: notice.id, kind: "NOTICE", disposition: "AVAILABLE", timezone: "Asia/Kolkata" };
      const event = pass(await call("operator", url + "/events/official", "POST", noticeInput, notice.version), 201);
      assert.equal(pass(await call("operator", url + "/events/official", "POST", noticeInput, notice.version), 201).id, event.id);
      assert.equal(pass(await call("operator", url + "/alerts")).followUp.latestVerifiedSource, null);
      pass(await call("reviewer", url + "/events/" + event.id + "/verify", "POST", { confirmed: true }, notice.version));
      const sourceUpdate = pass(await call("operator", url + "/alerts?limit=1")).followUp.latestVerifiedSource;
      assert.equal(sourceUpdate.id, event.id);
      assert.equal(sourceUpdate.evidence, "FIXTURE_ONLY");
      assert.equal(sourceUpdate.checkedAt, new Date(millis).toISOString());
      assert.match(sourceUpdate.sourceDateText, /[\u0c80-\u0cff]/);

      await call("operator", url + "/reminders", "POST",
        { dueAt: new Date(millis + 90_000).toISOString(), label: "RETURN_TO_DESK" }, notice.version).then(result => pass(result, 201));
      const dueAt = new Date(millis + 30_000).toISOString();
      const reminder = pass(await call("operator", url + "/reminders", "POST", { dueAt, label: "CHECK_STATUS" }, notice.version), 201);
      const actionId = await approval(url);
      pass(await call("reviewer", url + "/approved-actions/" + actionId + "/enqueue", "POST", {}), 202);
      const queued = pass(await call("operator", url + "/timeline?limit=1")).followUp;
      assert.equal(queued.nextReminder.id, reminder.id);
      assert.equal(queued.nextReminder.due, false);
      assert.equal(queued.latestSandboxHandoff.status, "QUEUED");
      assert.equal(queued.latestSandboxHandoff.receipt, null);

      millis += 30_000;
      const receipt = pass(await call("receiver", org + "/sandbox/inbox/" + actionId + "/ack", "POST", { receiptKey: expectedReceipt(actionId) }));
      assert.equal(receipt.status, "ACKED_SANDBOX");
      await app.close();
      app = await buildApp({ config, store: service.store, auth: service.tokenAuth, clock: () => new Date(millis).toISOString() });
      const response = pass(await call("operator", url + "/alerts?limit=1"));
      assert(response.items.length <= 1);
      assert(response.cursor);
      const { nextReminder, latestVerifiedSource, latestSandboxHandoff } = response.followUp;
      assert.equal(nextReminder.kind, "INTERNAL_REMINDER");
      assert.equal(nextReminder.internalDueAt, dueAt);
      assert.equal(nextReminder.due, true);
      assert.deepEqual(latestVerifiedSource, sourceUpdate);
      assert.equal(latestSandboxHandoff.kind, "SANDBOX_HANDOFF");
      assert.equal(latestSandboxHandoff.id, actionId);
      assert.deepEqual(latestSandboxHandoff.receipt, { kind: "SANDBOX_ACKNOWLEDGEMENT", receivedAt: new Date(millis).toISOString() });
      assert.equal((await call("outside", url + "/alerts")).statusCode, 404);
      assert.equal((await call("receiver", url + "/timeline")).statusCode, 403);
    });

    await t.test("T18/B11 close, hold, encrypted backup, controlled restore and durable purge", async () => {
      const id = "synthetic-04";
      const url = prefix(id);
      const closed = pass(await call("operator", url + "/close", "POST", { reason: "RESIDENT_REQUEST", authorized: true }, 1));
      const backup = pass(await call("admin", url + "/retention/backup", "POST", {}));
      assert(!backup.capsule.includes("inherit"));
      const restored = pass(await call("admin", url + "/retention/restore", "POST", { capsule: backup.capsule }, closed.version));
      const hold = pass(await call("admin", url + "/retention/hold", "POST", { hold: true }, restored.version));
      millis += 31 * 86_400_000;
      const path = org + "/retention/runs";
      assert.equal((await call("admin", path, "POST", { caseId: id, mode: "DRY_RUN" })).statusCode, 422);
      pass(await call("admin", url + "/retention/hold", "POST", { hold: false }, hold.version));
      const plan = pass(await call("admin", path, "POST", { caseId: id, mode: "DRY_RUN" }));
      assert.equal(pass(await call("admin", path, "POST", { caseId: id, mode: "EXECUTE", planId: plan.id })).status, "PURGED");
      assert.equal(await service.store.get(firestoreOrg + "/cases/" + id), undefined);
      assert.equal((await service.store.list(firestoreOrg + "/cases/" + id + "/revisions", { limit: 20 })).length, 0);
      assert.equal((await call("admin", url + "/retention/restore", "POST", { capsule: backup.capsule }, hold.version + 1)).statusCode, 404);
    });
  } finally { await app.close(); await deleteApp(service.app); }
});

