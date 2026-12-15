import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { LocalContactKeys } from "../apps/api/adapters/keys.js";
import { MemoryTaskQueue } from "../apps/api/adapters/tasks.js";
import { FakeTelephony } from "../apps/api/adapters/telephony/fake.js";
import { MockPhone, type Persona } from "../apps/mock-phone/index.js";
import { Core, orgPath } from "../apps/api/core.js";
import { AiGateway } from "../apps/api/ai/gateway.js";
import { FixtureAgentTransport, type AgentRequest, type AgentTransport } from "../apps/api/ai/fixtures.js";
import { agentKeys } from "../packages/contracts/aiSchemas.js";
import { headMessage } from "../apps/api/translog.js";
import { verifyInclusion } from "../packages/domain/translog.js";
import { verify } from "node:crypto";
import { LiRAError } from "../packages/contracts/errors.js";
import { MemoryStore, type Transaction } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";
import type { PrintDocument, Printer } from "../packages/reporting/print.js";
import type { PaymentsPort } from "../packages/domain/ports.js";
import { createHmac } from "node:crypto";

const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const endpoint = "/v1/orgs/org-a";
const seats = { operator: "OPERATOR", central: "CENTRAL_REVIEWER", safety: "SAFETY_LEAD", admin: "ADMIN", witness: "WITNESS", reviewer: "REVIEWER", dlsa: "DLSA_PARTNER" } as const;
const tokenOf = (uid: string) => "synthetic-" + uid + "-token-aaaaaaaaaaaaaaaaaaaa";
let key = 0;
const headers = (version?: number, uid: keyof typeof seats = "operator") => ({ authorization: "Bearer " + tokenOf(uid),
  "idempotency-key": "v2-test-key-" + String(++key).padStart(4, "0"), ...(version ? { "if-match": '"v' + version + '"' } : {}) });

async function setup(override = config, store = new MemoryStore(), extra: { printer?: Printer; payments?: PaymentsPort } = {}) {
  const time = { now: "2026-12-09T10:00:00.000Z" };
  const telephony = new FakeTelephony(override.webhookToken);
  const tasks = new MemoryTaskQueue();
  await store.transaction(async tx => {
    for (const [uid, role] of Object.entries(seats)) tx.put(orgPath("org-a") + "/members/" + uid, { uid, role, active: true });
    tx.put(orgPath("org-a") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("org-a") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
  });
  let n = 0;
  const app = await buildApp({ store, rate: 2000, config: override, telephony, tasks, ...extra, clock: () => time.now, ids: () => "id" + String(++n).padStart(6, "0"),
    auth: { async verify(value) {
      const uid = Object.keys(seats).find(seat => tokenOf(seat) === value);
      if (!uid) throw new LiRAError(401, "UNAUTHENTICATED");
      return uid;
    } } });
  const made = await app.inject({ method: "POST", url: endpoint + "/cases", headers: headers(),
    payload: { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "test-v1",
      // Real desks must name the land; practice mode may leave it out.
      ...(override.mode === "EMULATOR" ? {} : { parcel: { district: "Mandya", taluk: "Mandya", hobli: "Kasaba", village: "Demo", surveyNumber: "7", hissaNumber: "1" } }) } });
  assert.equal(made.statusCode, 201, made.body);
  /** Delivers due tasks in time order, letting the mock phone answer each call, until `until`. */
  const drain = async (until: string, phone?: MockPhone) => {
    for (;;) {
      const first = tasks.pending().filter(task => task.at <= until).sort((a, b) => a.at.localeCompare(b.at))[0];
      if (!first) break;
      if (first.at > time.now) time.now = first.at;
      for (const task of tasks.take(time.now)) {
        const done = await app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": override.webhookToken }, payload: task });
        assert.equal(done.statusCode, 200, done.body);
      }
      await phone?.run();
    }
    if (until > time.now) time.now = until;
  };
  return { app, store, time, telephony, tasks, drain, path: endpoint + "/cases/" + made.json().id, version: made.json().version as number };
}
const newCase = async (app: Awaited<ReturnType<typeof setup>>["app"]) => {
  const made = await app.inject({ method: "POST", url: endpoint + "/cases", headers: headers(),
    payload: { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "test-v1" } });
  return { path: endpoint + "/cases/" + made.json().id, version: made.json().version as number };
};
const member = (token: string, kin: string, sex: string, extra: Record<string, unknown> = {}) => ({
  token, kin, sex, alive: "ALIVE", label: kin.toLowerCase(), minor: false, isApplicant: false, language: "kn", ownPhone: true, elderly: false, ...extra });

test("M1 family intake, open questions, contact list, sibling list and death claim over HTTP", async () => {
  const { app, path, version } = await setup();
  try {
    const people = [member("H1", "CHILD", "M", { isApplicant: true, label: "Ravi" }), member("H2", "CHILD", "M", { alive: "DEATH_VERIFIED", label: "Suresh" }),
      member("H3", "CHILD", "F", { via: "H2" }), member("H4", "SPOUSE", "F", { elderly: true }), member("H5", "PARENT", "M")];
    const names = await app.inject({ method: "POST", url: path + "/family/intake", headers: headers(version),
      payload: { deceasedSex: "M", people: [{ ...people[0], name: "real name" }] } });
    assert.equal(names.statusCode, 400, "real names are not accepted in case data");
    const loop = await app.inject({ method: "POST", url: path + "/family/intake", headers: headers(version),
      payload: { deceasedSex: "M", people: [member("H1", "CHILD", "M", { via: "H1" })] } });
    assert.equal(loop.statusCode, 422, loop.body);
    const intake = await app.inject({ method: "POST", url: path + "/family/intake", headers: headers(version), payload: { deceasedSex: "M", people } });
    assert.equal(intake.statusCode, 201, intake.body);
    let current = intake.json().version as number;
    const again = await app.inject({ method: "POST", url: path + "/family/intake", headers: headers(current), payload: { deceasedSex: "M", people } });
    assert.equal(again.statusCode, 409);

    const listed = (await app.inject({ url: path + "/persons", headers: headers() })).json().items as { id: string; displayToken: string; channelPlan: string; branchOf?: string }[];
    assert.equal(listed.length, 5);
    const byToken = Object.fromEntries(listed.map(row => [row.displayToken, row]));
    assert.equal(byToken.H4!.channelPlan, "IN_PERSON_DAY0");
    assert.equal(byToken.H3!.branchOf, byToken.H2!.id);

    const answers = await app.inject({ method: "POST", url: path + "/family/answers", headers: headers(current), payload: { religion: "HINDU", will: "YES" } });
    assert.equal(answers.statusCode, 200, answers.body);
    current = answers.json().version;
    const run = await app.inject({ method: "POST", url: path + "/rules/run", headers: headers(current), payload: {} });
    assert.equal(run.statusCode, 200, run.body);
    current = run.json().version;
    const rules = (await app.inject({ url: path + "/rules", headers: headers() })).json();
    // A death typed at intake is only a report, so that person is still contacted.
    assert.deepEqual(rules.contactList.map((row: { token: string }) => row.token).sort(), ["H1", "H2", "H3", "H4"]);
    assert(rules.routing.includes("WILL_REVIEW"));
    assert(rules.openQuestions.includes("ACQUISITION_TYPE"));
    assert.doesNotMatch(JSON.stringify(rules), /share|fraction|exclud/i);

    const siblings = await app.inject({ method: "POST", url: path + "/persons/" + byToken.H1!.id + "/sibling-list", headers: headers(current),
      payload: { labels: ["Suresh", "Mohan"], unprimed: true } });
    assert.equal(siblings.statusCode, 200, siblings.body);
    current = siblings.json().version;
    const claim = await app.inject({ method: "POST", url: path + "/persons/" + byToken.H4!.id + "/death-claim", headers: headers(current),
      payload: { certificateVerified: false, triedOwnNumber: true, triedSpouse: true, triedChildren: true } });
    assert.equal(claim.statusCode, 200, claim.body);
    current = claim.json().version;
    const widow = (await app.inject({ url: path + "/persons/" + byToken.H4!.id, headers: headers() })).json();
    assert.equal(widow.alive, "REPORTED_DECEASED");
    assert(widow.flags.includes("DEATH_CLAIM_UNVERIFIED"));

    const rerun = await app.inject({ method: "POST", url: path + "/rules/run", headers: headers(current), payload: {} });
    assert.equal(rerun.statusCode, 200, rerun.body);
    const after = (await app.inject({ url: path + "/rules", headers: headers() })).json();
    assert(after.contactList.some((row: { token: string; basis: string[] }) => row.token === "H4" && row.basis.includes("DEATH_UNVERIFIED")));
    assert.equal(after.revision, 2);
    // The applicant's own sibling list names "Mohan", whom the family graph never listed.
    assert(after.flags.some((flag: { kind: string; closed: boolean }) => flag.kind === "POSSIBLE_MISSING_HEIR" && !flag.closed));
  } finally { await app.close(); }
});

test("M2 T43/T44/T50/T51/T64/T65/T74 contact vault, provenance, blocklists, protected mode and opt-out", async () => {
  const { app, store, path, version } = await setup();
  try {
    const people = [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F"), member("H3", "CHILD", "M"), member("H4", "SPOUSE", "F")];
    let current = (await app.inject({ method: "POST", url: path + "/family/intake", headers: headers(version), payload: { deceasedSex: "M", people } })).json().version as number;
    const ids = Object.fromEntries(((await app.inject({ url: path + "/persons", headers: headers() })).json().items as { id: string; displayToken: string }[])
      .map(row => [row.displayToken, row.id]));
    const add = async (token: string, body: Record<string, unknown>, uid: keyof typeof seats = "operator", at = path) => {
      const response = await app.inject({ method: "POST", url: at + "/persons/" + ids[token] + "/contacts", headers: headers(current, uid), payload: { kind: "MOBILE", ...body } });
      if (response.statusCode < 300) current = response.json().version;
      return response;
    };
    const operatorLookup = await new LocalContactKeys(config.cursorSecret).lookup("+919800000009");
    await store.transaction(async tx => tx.put(orgPath("org-a") + "/blockedNumbers/" + operatorLookup, { id: operatorLookup, reason: "OPERATOR_NUMBER" }));

    assert.equal((await add("H1", { value: "98450 11111", source: "APPLICANT" })).json().status, "CONTACT_SINGLE_SOURCE");
    // T43: the applicant's word, then one other heir, is not enough; a second independent heir makes it count.
    assert.equal((await add("H2", { value: "+91 9845022222", source: "APPLICANT" })).json().status, "CONTACT_SINGLE_SOURCE");
    assert.equal((await add("H2", { value: "9845022222", source: "NON_APPLICANT_HEIR", byToken: "H3" })).json().status, "CONTACT_SINGLE_SOURCE");
    assert.equal((await add("H2", { value: "09845022222", source: "NON_APPLICANT_HEIR", byToken: "H4" })).json().status, "CONTACT_COUNTS");
    assert.equal((await add("H2", { value: "9845022222", source: "NON_APPLICANT_HEIR", byToken: "H1" })).statusCode, 422);
    // T44: the applicant's own number and operator numbers are never a route to another heir.
    assert.equal((await add("H3", { value: "9845011111", source: "APPLICANT" })).json().status, "CONTACT_BLOCKED_APPLICANT_NUMBER");
    assert.equal((await add("H3", { value: "9800000009", source: "OPERATOR_ENTRY" })).json().status, "CONTACT_BLOCKED_OPERATOR_NUMBER");
    assert.equal((await add("H3", { value: "12345", source: "APPLICANT" })).statusCode, 400);
    await add("H4", { value: "9845044444", source: "HEIR_SELF" });

    // T74: staff see only a masked hint.
    const listed = await app.inject({ url: path + "/persons/" + ids.H2 + "/contacts", headers: headers() });
    assert.equal(listed.statusCode, 200, listed.body);
    assert.deepEqual(listed.json().items.map((row: { masked: string; counts: boolean }) => [row.masked, row.counts]), [["••••••••22", true]]);
    assert.doesNotMatch(listed.body, /9845022222/);
    const raw = await store.list<{ cipher: string }>(orgPath("org-a") + "/contactVault", { limit: 50 });
    assert(raw.every(row => !JSON.stringify(row).includes("9845022222")));

    // T50/T51: protected mode; only central staff see contact state, and each view is audited.
    assert.equal((await app.inject({ method: "POST", url: path + "/persons/" + ids.H2 + "/protect", headers: headers(current), payload: {} })).statusCode, 403);
    const protect = await app.inject({ method: "POST", url: path + "/persons/" + ids.H2 + "/protect", headers: headers(current, "safety"), payload: {} });
    assert.equal(protect.statusCode, 200, protect.body);
    current = protect.json().version;
    const operatorView = (await app.inject({ url: path + "/persons/" + ids.H2, headers: headers() })).json();
    assert.equal(operatorView.protected, true);
    for (const field of ["contactStatus", "channelPlan", "identityTier", "flags", "heardAt"]) assert(!(field in operatorView), field);
    assert.deepEqual((await app.inject({ url: path + "/persons/" + ids.H2 + "/contacts", headers: headers() })).json().items, []);
    const centralView = await app.inject({ url: path + "/persons/" + ids.H2, headers: headers(undefined, "central") });
    assert.equal(centralView.statusCode, 200, centralView.body);
    assert.equal(centralView.json().contactStatus, "NOT_STARTED");
    const audit = await store.list<{ kind: string; target?: string }>(orgPath("org-a") + "/audit", { limit: 200 });
    assert(audit.some(row => row.kind === "PROTECTED_RECORD_VIEWED" && row.target === ids.H2));
    assert(!audit.some(row => row.kind === "PROTECTED_RECORD_VIEWED" && row.target !== ids.H2));

    // T64: opt-out ends contact on that number across cases for 90 days; the heir stays listed.
    const optOut = await app.inject({ method: "POST", url: path + "/persons/" + ids.H4 + "/opt-out", headers: headers(current), payload: {} });
    assert.equal(optOut.statusCode, 200, optOut.body);
    current = optOut.json().version;
    const declined = (await app.inject({ url: path + "/persons/" + ids.H4, headers: headers() })).json();
    assert.equal(declined.contactStatus, "DECLINED_CONTACT");

    // A second case for the same family numbers.
    const second = await newCase(app);
    current = second.version;
    current = (await app.inject({ method: "POST", url: second.path + "/family/intake", headers: headers(current), payload: { deceasedSex: "M", people } })).json().version;
    Object.assign(ids, Object.fromEntries(((await app.inject({ url: second.path + "/persons", headers: headers() })).json().items as { id: string; displayToken: string }[])
      .map(row => [row.displayToken, row.id])));
    assert.equal((await add("H4", { value: "9845044444", source: "HEIR_SELF" }, "operator", second.path)).json().status, "CONTACT_BLOCKED_DNC");
    // T65: a number used in another case within 30 days needs a central reviewer.
    const reused = await add("H2", { value: "9845022222", source: "HEIR_SELF" }, "operator", second.path);
    assert.equal(reused.statusCode, 422);
    assert.equal(reused.json().error.code, "CENTRAL_REVIEW_REQUIRED");
    assert.equal((await add("H2", { value: "9845022222", source: "HEIR_SELF" }, "central", second.path)).json().status, "CONTACT_COUNTS");
  } finally { await app.close(); }
});

const plusMinutes = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();
type Attempt = { id: string; channel: string; outcome: string; scheduledAt: string };
type OutreachRow = { personId: string; token: string; contactStatus?: string; heard?: boolean; handedOff?: boolean; attempts?: Attempt[] };

async function family(ctx: Awaited<ReturnType<typeof setup>>, people: ReturnType<typeof member>[], numbers: Record<string, string>) {
  const { app, path } = ctx;
  let current = (await app.inject({ method: "POST", url: path + "/family/intake", headers: headers(ctx.version), payload: { deceasedSex: "M", people } })).json().version as number;
  current = (await app.inject({ method: "POST", url: path + "/family/answers", headers: headers(current), payload: { religion: "HINDU" } })).json().version;
  const ids = Object.fromEntries(((await app.inject({ url: path + "/persons", headers: headers() })).json().items as { id: string; displayToken: string }[])
    .map(row => [row.displayToken, row.id]));
  for (const [token, value] of Object.entries(numbers)) {
    const added = await app.inject({ method: "POST", url: path + "/persons/" + ids[token] + "/contacts", headers: headers(current), payload: { kind: "MOBILE", value, source: "HEIR_SELF" } });
    assert.equal(added.json().status, "CONTACT_COUNTS", added.body);
    current = added.json().version;
  }
  current = (await app.inject({ method: "POST", url: path + "/rules/run", headers: headers(current), payload: {} })).json().version;
  const started = await app.inject({ method: "POST", url: path + "/outreach/start", headers: headers(current), payload: {} });
  assert.equal(started.statusCode, 200, started.body);
  return { ids, current: started.json().version as number };
}
const outreachRows = async (ctx: Awaited<ReturnType<typeof setup>>) => {
  const rows = (await ctx.app.inject({ url: ctx.path + "/outreach", headers: headers() })).json().items as OutreachRow[];
  return Object.fromEntries(rows.map(row => [row.token, row]));
};

test("M3 T47/T48/T55/T56/T63 outreach ladder with the mock phone", async () => {
  const ctx = await setup();
  const { app, telephony, time, drain, store } = ctx;
  try {
    const numbers = { H1: "9845000001", H2: "9845000002", H4: "9845000004", H5: "9845000005" };
    const personas: Record<string, Persona> = { "+919845000001": "CONFIRMS", "+919845000002": "NO_ANSWER", "+919845000004": "PRESS_9", "+919845000005": "DISPUTES" };
    const phone = new MockPhone(app, telephony, config.webhookToken, personas);
    const start = time.now;
    await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F"), member("H3", "CHILD", "F", { elderly: true, ownPhone: false }),
      member("H4", "SPOUSE", "F"), member("H5", "CHILD", "M")], numbers);
    const unsigned = await app.inject({ method: "POST", url: "/v1/telephony/fake/status", payload: { attemptToken: "x".repeat(20), status: "busy" } });
    assert.equal(unsigned.statusCode, 401);

    await drain(plusMinutes(start, 10 * 1440), phone);
    const rows = await outreachRows(ctx);
    // T47: the elderly heir without a phone is visited on day 0; heads-up SMS goes 10 minutes before the first pushed call.
    assert.deepEqual(rows.H3!.attempts!.map(row => [row.channel, row.scheduledAt]).slice(0, 1), [["IN_PERSON", start]]);
    const h2 = rows.H2!.attempts!;
    const sms = h2.filter(row => row.channel === "SMS_HEADSUP"), calls = h2.filter(row => row.channel === "PUSH_CALL");
    assert.equal(Date.parse(calls[0]!.scheduledAt) - Date.parse(sms[0]!.scheduledAt), 10 * 60_000);
    assert(telephony.sms.filter(row => row.templateId === "HEADSUP_KN").every(row => JSON.stringify(row.vars) === JSON.stringify({ village: "ka-demo" })), "I07: neutral SMS wording, no names");
    // T63/V9: never more than 1 SMS and 2 pushed calls per heir before consent.
    for (const row of Object.values(rows)) {
      assert((row.attempts ?? []).filter(item => item.channel.startsWith("SMS_")).length <= 1, row.token);
      assert((row.attempts ?? []).filter(item => item.channel === "PUSH_CALL").length <= 2, row.token);
    }
    // T56/V2: only a completed readback means heard; unanswered calls never do.
    assert.equal(rows.H1!.heard, true);
    assert.equal(rows.H1!.contactStatus, "HEARD_CONFIRMED");
    assert.equal(rows.H5!.contactStatus, "OBJECTION_PENDING");
    assert.equal(rows.H2!.heard, false);
    assert.equal(rows.H2!.contactStatus, "IN_PROGRESS");
    assert(calls.every(row => row.outcome === "NO_ANSWER"));
    // T55/S04: press 9 records nothing.
    assert.equal(rows.H4!.heard, false);
    assert(rows.H4!.attempts!.some(row => row.outcome === "PRESSED_9_LATER"));
    const stored = await store.list<{ outcome: string; script?: { answers: object } }>(ctx.path.replace("/v1/", "") + "/attempts", { limit: 200 });
    assert(stored.filter(row => row.outcome === "PRESSED_9_LATER").every(row => JSON.stringify(row.script?.answers) === "{}"));
    // Ladder steps after the cap: alternate-number request, letter, in-person escalation; never NOT_REACHED.
    assert.deepEqual([...new Set(h2.map(row => row.channel))].sort(), ["IN_PERSON", "LETTER", "PUSH_CALL", "SMS_HEADSUP"]);
    assert(Object.values(rows).every(row => row.contactStatus !== "NOT_REACHED_NOT_INFORMED"));

    // T48: H2's missed call at 20:00 IST is returned within 15 minutes; at 22:00 IST it waits for 08:00.
    const evening = "2026-12-19T14:30:00.000Z";
    time.now = evening;
    personas["+919845000002"] = "CONFIRMS";
    assert.equal((await phone.missedCall("+91 98450 00002", "org-a")).statusCode, 200);
    assert.equal((await phone.missedCall("9999999999", "org-a")).statusCode, 200, "unknown numbers learn nothing");
    await drain(plusMinutes(evening, 20), phone);
    const after = await outreachRows(ctx);
    const callback = after.H2!.attempts!.find(row => row.channel === "CALLBACK")!;
    assert(Date.parse(callback.scheduledAt) - Date.parse(evening) <= 15 * 60_000);
    assert.equal(after.H2!.contactStatus, "HEARD_CONFIRMED");
    time.now = "2026-12-19T16:30:00.000Z";
    await phone.missedCall("9845000005", "org-a");
    const late = (await outreachRows(ctx)).H5!.attempts!.filter(row => row.channel === "CALLBACK").at(-1)!;
    assert.equal(late.scheduledAt, "2026-12-20T02:30:00.000Z");
  } finally { await ctx.app.close(); }
});

test("M3 T76 the cost cap hands the heir to the neutral fund and never marks them not reached", async () => {
  const ctx = await setup({ ...config, ladder: { ...config.ladder, costCapPaise: 400 } });
  try {
    const phone = new MockPhone(ctx.app, ctx.telephony, config.webhookToken, {});
    await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F")], { H2: "9845000002" });
    await ctx.drain(plusMinutes(ctx.time.now, 10 * 1440), phone);
    const rows = await outreachRows(ctx);
    assert.equal(rows.H2!.handedOff, true);
    assert.equal(rows.H2!.contactStatus, "IN_PROGRESS");
    assert.equal(rows.H2!.heard, false);
  } finally { await ctx.app.close(); }
});

/** Runs every transaction body once with writes thrown away, then for real: what Firestore does when two writers collide. */
class RetryingStore extends MemoryStore {
  override async transaction<T>(callback: (tx: Transaction) => Promise<T>) {
    await super.transaction(async tx => {
      try { await callback({ get: tx.get, list: tx.list, put: () => {}, create: () => {}, remove: () => {} }); } catch { /* the aborted run */ }
    });
    return super.transaction(callback);
  }
}

test("Review fix 1: a retried transaction never sends a call or SMS twice (V9)", async () => {
  const ctx = await setup(config, new RetryingStore());
  try {
    const phone = new MockPhone(ctx.app, ctx.telephony, config.webhookToken, {});
    await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F")], { H2: "9845000002" });
    await ctx.drain(plusMinutes(ctx.time.now, 10 * 1440), phone);
    assert.equal(ctx.telephony.sms.length, 1);
    assert.equal(ctx.telephony.calls.length, 2);
    const evening = "2026-12-19T14:30:00.000Z";
    ctx.time.now = evening;
    await phone.missedCall("9845000002", "org-a");
    await ctx.drain(plusMinutes(evening, 20), phone);
    assert.equal(ctx.telephony.calls.length, 3, "one callback, dialled once");
  } finally { await ctx.app.close(); }
});

test("Review fix 2: real-data modes refuse outreach through fake telephony", async () => {
  const ctx = await setup({ ...config, mode: "AUTHORIZED_DESK" });
  try {
    let current = (await ctx.app.inject({ method: "POST", url: ctx.path + "/family/intake", headers: headers(ctx.version),
      payload: { deceasedSex: "M", people: [member("H1", "CHILD", "M", { isApplicant: true })] } })).json().version as number;
    current = (await ctx.app.inject({ method: "POST", url: ctx.path + "/rules/run", headers: headers(current), payload: {} })).json().version;
    const started = await ctx.app.inject({ method: "POST", url: ctx.path + "/outreach/start", headers: headers(current), payload: {} });
    assert.equal(started.statusCode, 422, started.body);
    assert.equal(started.json().error.code, "TELEPHONY_NOT_CONFIGURED");
    assert.equal(ctx.telephony.sms.length + ctx.telephony.calls.length, 0);
  } finally { await ctx.app.close(); }
});

test("M4 T45/T57-T60 statements, receipts, read-back, signed heads, proofs and witnesses", async () => {
  const ctx = await setup();
  const { app, telephony, time, drain, path } = ctx;
  const hook = { "x-lira-webhook-token": config.webhookToken };
  try {
    const personas: Record<string, Persona> = { "+919845000002": "CONFIRMS", "+919845000003": "SPEAKS_ANSWERS" };
    const phone = new MockPhone(app, telephony, config.webhookToken, personas);
    const { ids } = await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F"), member("H3", "CHILD", "M")],
      { H1: "9845000001", H2: "9845000002", H3: "9845000003" });
    await drain(plusMinutes(time.now, 60), phone);
    const statementsOf = async (token: string) => (await app.inject({ url: path + "/persons/" + ids[token] + "/statements", headers: headers() })).json().items;
    const caseVersion = async () => (await app.inject({ url: path, headers: headers() })).json().version as number;

    // T57: H2 confirmed and consented on the call; the receipt SMS carries only the code.
    const [h2v1] = await statementsOf("H2");
    assert.equal(h2v1.status, "RECORDED");
    const receipt = telephony.sms.find(row => row.templateId === "RECEIPT_KN" && row.to === "+919845000002")!;
    assert.deepEqual(Object.keys(receipt.vars), ["code"]);
    const code = receipt.vars.code!;

    // T59: read-back only to the heir's own number, wrong codes return nothing, five tries a day.
    const readback = async (from: string, value: string) =>
      (await app.inject({ method: "POST", url: "/v1/telephony/fake/readback", headers: hook, payload: { from, org: "org-a", code: value } })).json();
    assert.equal((await readback("9845000002", code)).found, true);
    assert.deepEqual((await readback("9845000002", code)).items.map((row: { itemCode: string }) => row.itemCode), ["ANYONE_MISSING", "ANYONE_WRONG"]);
    const wrong = code.slice(0, 8) + (code[8] === "2" ? "3" : "2") + code[9];
    assert.deepEqual(await readback("9845000002", wrong), { found: false });
    assert.deepEqual(await readback("9845000001", code), { found: false }, "another heir's number hears nothing");
    await readback("9845000002", code);
    await readback("9845000002", code);
    assert.deepEqual(await readback("9845000002", code), { found: false }, "sixth try in a day");
    assert.equal((await app.inject({ method: "POST", url: "/v1/telephony/fake/readback", payload: { from: "9845000002", org: "org-a", code } })).statusCode, 401);

    // T45/V5/V18: an in-person "I don't want my share" is held, noted as no legal effect, and the call statement stays untouched.
    const inPerson = await app.inject({ method: "POST", url: path + "/statements/in-person", headers: headers(await caseVersion()), payload: { personId: ids.H2,
      answers: [{ itemCode: "ANYONE_MISSING", value: "NONE" }, { itemCode: "RELINQUISH_WISH", value: "YES" }], heirCodeOk: true, referee: false, consent: false } });
    assert.equal(inPerson.statusCode, 201, inPerson.body);
    const [h2first, h2second] = await statementsOf("H2");
    assert.deepEqual(h2first, h2v1);
    assert.equal(h2second.status, "PENDING_PRIVATE_CONFIRMATION");
    assert.equal(h2second.noLegalEffectNote, true);
    assert.equal((await app.inject({ url: path + "/persons/" + ids.H2, headers: headers() })).json().contactStatus, "PENDING_PRIVATE_CONFIRMATION");

    // R02: spoken answers wait for a central reviewer; only the latest version can be reviewed.
    const [h3v1] = await statementsOf("H3");
    assert.equal(h3v1.status, "PENDING_SPOKEN_REVIEW");
    const review = (version: number) => app.inject({ method: "POST", url: path + "/statements/" + h3v1.id + "/spoken-review", headers: headers(version, "central"),
      payload: { answers: [{ itemCode: "ANYONE_MISSING", value: "NONE" }, { itemCode: "ANYONE_WRONG", value: "NONE" }] } });
    const reviewed = await review(await caseVersion());
    assert.equal(reviewed.statusCode, 200, reviewed.body);
    assert.equal((await statementsOf("H3"))[1].status, "RECORDED");
    const again = await review(await caseVersion());
    assert.equal(again.statusCode, 409);
    assert.equal(again.json().error.code, "STATEMENT_SUPERSEDED");

    // A replayed call status never rewrites an ended call.
    const h1call = telephony.calls.find(row => row.to === "+919845000001")!;
    await app.inject({ method: "POST", url: "/v1/telephony/fake/status", headers: hook, payload: { attemptToken: h1call.attemptToken, status: "completed" } });
    const h1 = (await outreachRows(ctx)).H1!;
    assert(h1.attempts!.filter(row => row.channel === "PUSH_CALL").every(row => row.outcome === "NO_ANSWER"));

    // T58/R06: a signed head, a verifiable inclusion proof for every statement, and witnesses.
    const signed = await app.inject({ method: "POST", url: endpoint + "/log/heads", headers: headers(undefined, "admin"), payload: {} });
    assert.equal(signed.statusCode, 200, signed.body);
    const head = (await app.inject({ url: endpoint + "/log/heads/latest", headers: headers(undefined, "admin") })).json();
    assert(verify("sha256", Buffer.from(headMessage("org-a", head)), head.publicKey, Buffer.from(head.signature, "base64")));
    for (const statement of [...await statementsOf("H2"), ...await statementsOf("H3")]) {
      const proof = (await app.inject({ url: endpoint + "/log/proof/" + statement.leafIndex + "?size=" + head.size, headers: headers(undefined, "admin") })).json();
      assert.equal(proof.leafHash, statement.leafHash);
      assert(verifyInclusion(proof.index, proof.size, proof.leafHash, proof.proof, head.rootHash));
    }
    // T60: one witness agrees, one saw a different root: an incident opens.
    const witness = (name: string, rootHash: string) => app.inject({ method: "POST", url: endpoint + "/log/witness", headers: headers(undefined, "witness"),
      payload: { witness: name, size: head.size, rootHash } });
    assert.equal((await witness("dlsa", head.rootHash)).json().status, "WITNESS_AGREED");
    assert.equal((await witness("ngo", "0".repeat(64))).json().status, "WITNESS_MISMATCH");
    const incidents = await ctx.store.list<{ kind: string; witness: string }>(orgPath("org-a") + "/incidents", { limit: 10 });
    assert.deepEqual(incidents.map(row => [row.kind, row.witness]), [["LOG_WITNESS_MISMATCH", "ngo"]]);
  } finally { await app.close(); }
});

test("M5 T46/T49/T53/T61/T62/T76 readiness, two-person not-reached, freeze, submit to VA, referrals, evidence pack", async () => {
  const printed: PrintDocument[] = [];
  const ctx = await setup(config, new MemoryStore(), { printer: { async pdf(document) { printed.push(document); return Buffer.from("%PDF-1.7 test"); } } });
  const { app, telephony, time, drain, path } = ctx;
  const post = (url: string, version: number, seat: keyof typeof seats, payload: object = {}) =>
    app.inject({ method: "POST", url: path + url, headers: headers(version, seat), payload });
  const caseVersion = async () => (await app.inject({ url: path, headers: headers() })).json().version as number;
  try {
    const phone = new MockPhone(app, telephony, config.webhookToken, { "+919845000001": "CONFIRMS", "+919845000002": "CONFIRMS", "+919845000003": "NO_ANSWER" });
    const { ids } = await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F"), member("H3", "CHILD", "M")],
      { H1: "9845000001", H2: "9845000002", H3: "9845000003" });
    await drain(plusMinutes(time.now, 3 * 1440), phone);
    assert.equal((await app.inject({ method: "POST", url: path + "/assign", headers: headers(await caseVersion(), "admin"), payload: { staff: ["operator", "reviewer"] } })).statusCode, 200);

    const ready = async () => (await app.inject({ url: path + "/readiness", headers: headers() })).json();
    assert.equal((await ready()).state, "INCOMPLETE");
    assert((await ready()).reasons.some((reason: string) => reason.endsWith(":H3")));
    assert.doesNotMatch(JSON.stringify(await ready()), /9845|share/);

    // V15/T76: one person cannot mark a heir not reached; the second person's decision keeps the file INCOMPLETE.
    const proposed = await post("/persons/" + ids.H3 + "/not-reached", await caseVersion(), "operator");
    assert.equal(proposed.json().status, "NOT_REACHED_PROPOSED", proposed.body);
    assert.equal((await post("/persons/" + ids.H3 + "/not-reached", await caseVersion(), "operator")).statusCode, 403, "the proposer cannot confirm");
    assert.equal((await post("/persons/" + ids.H3 + "/not-reached", await caseVersion(), "central")).json().status, "NOT_REACHED_APPLIED");
    assert((await ready()).reasons.includes("HEIR_NOT_REACHED_NOT_INFORMED:H3"));

    // A12/T61: a freeze is logged and blocks submission until lifted.
    const frozen = await post("/freeze", await caseVersion(), "dlsa", { reasonCode: "HEIR_COMPLAINT" });
    assert.equal(frozen.json().status, "FROZEN", frozen.body);
    assert.equal((await app.inject({ url: path, headers: headers() })).json().stage, "FROZEN");
    const blocked = await post("/submit-to-va", await caseVersion(), "operator");
    assert.equal(blocked.json().error.code, "CASE_FROZEN", blocked.body);
    assert.equal((await post("/unfreeze", await caseVersion(), "safety")).json().status, "UNFROZEN");

    // V20/T62: mediation is blocked while a listed heir is unreached; a referral needs consent.
    assert.equal((await post("/referrals", await caseVersion(), "operator", { personId: ids.H2, to: "DLSA", kind: "MEDIATION" })).json().status, "REFERRAL_BLOCKED_UNREACHED_HEIR");
    assert.equal((await post("/referrals", await caseVersion(), "operator", { personId: ids.H2, to: "DLSA", kind: "LEGAL_AID" })).json().status, "REFERRAL_OFFERED");
    assert.equal((await post("/referrals", await caseVersion(), "operator", { personId: ids.H3, to: "DLSA", kind: "LEGAL_AID" })).json().error.code, "CONSENT_REQUIRED");

    // A05/T53: operator proposes, an independent reviewer confirms; every heir hears at the same moment, INCOMPLETE label kept.
    assert.equal((await post("/submit-to-va", await caseVersion(), "operator")).json().status, "SUBMIT_TO_VA_PROPOSED");
    const smsBefore = telephony.sms.length;
    const submitted = await post("/submit-to-va", await caseVersion(), "reviewer");
    assert.equal(submitted.json().status, "SUBMIT_TO_VA_APPLIED", submitted.body);
    assert.equal((await app.inject({ url: path, headers: headers() })).json().stage, "SUBMITTED_TO_VA");
    const told = telephony.sms.slice(smsBefore);
    assert(told.every(row => row.templateId === "FILE_SUBMITTED_KN" && row.vars.label === "INCOMPLETE"));
    assert.deepEqual(told.map(row => row.to).sort(), ["+919845000001", "+919845000002"]);
    assert((await outreachRows(ctx)).H3!.attempts!.some(row => row.channel === "LETTER"), "H3's pre-consent SMS is used up: a letter instead (V9)");

    // R11 + V19: evidence pack with proofs; the VA packet says INCOMPLETE.
    assert.equal((await app.inject({ method: "POST", url: endpoint + "/log/heads", headers: headers(undefined, "admin"), payload: {} })).statusCode, 200);
    const pack = (await app.inject({ url: path + "/evidence-pack", headers: headers(undefined, "central") })).json();
    assert.equal(pack.items.length, 2);
    assert.match(pack.footer, /Not a title certificate/);
    const pdf = await app.inject({ url: path + "/va-packet/pdf", headers: headers() });
    assert.equal(pdf.statusCode, 200, pdf.body);
    assert.match(printed[0]!.subheading, /^INCOMPLETE/);
    assert.doesNotMatch(JSON.stringify(printed[0]), /9845/);
  } finally { await app.close(); }
});

test("M6 T66/T67/T68 watchers, same-moment official date, protected suppression, outcome diff, public index", async () => {
  const ctx = await setup();
  const { app, telephony, time, drain, path, store } = ctx;
  const post = (url: string, version: number, seat: keyof typeof seats, payload: object = {}) =>
    app.inject({ method: "POST", url: path + url, headers: headers(version, seat), payload });
  const caseVersion = async () => (await app.inject({ url: path, headers: headers() })).json().version as number;
  try {
    const phone = new MockPhone(app, telephony, config.webhookToken, { "+919845000001": "CONFIRMS", "+919845000002": "CONFIRMS", "+919845000003": "CONFIRMS" });
    const { ids } = await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F"), member("H3", "CHILD", "M")],
      { H1: "9845000001", H2: "9845000002", H3: "9845000003" });
    await drain(plusMinutes(time.now, 60), phone);
    assert.equal((await post("/persons/" + ids.H2 + "/protect", await caseVersion(), "safety")).statusCode, 200);
    assert.equal((await app.inject({ method: "POST", url: path + "/assign", headers: headers(await caseVersion(), "admin"), payload: { staff: ["operator", "reviewer"] } })).statusCode, 200);
    assert.equal((await post("/official-alerts", await caseVersion(), "reviewer", { kind: "OFFICIAL_NOTICE_DATE", officialDateText: "x" })).json().error.code, "NO_WATCHERS");
    assert.equal((await post("/watches", await caseVersion(), "operator")).json().count, 3);
    assert.equal((await post("/watches", await caseVersion(), "operator")).json().count, 0, "watching twice adds nothing");

    // T66/V12: the printed date is quoted exactly; no deadline is computed. Every watcher at the same moment; protected H2 gets no SMS.
    const printed = "15-01-2027 (ದಿನಾಂಕ)";
    const before = telephony.sms.length;
    const notice = await post("/official-alerts", await caseVersion(), "reviewer", { kind: "OFFICIAL_NOTICE_DATE", officialDateText: printed, noticeName: "Late K. Ramaiah" });
    assert.equal(notice.statusCode, 201, notice.body);
    const told = telephony.sms.slice(before);
    assert.deepEqual(told.map(row => row.to).sort(), ["+919845000001", "+919845000003"]);
    assert(told.every(row => row.templateId === "NOTICE_DATE_KN" && JSON.stringify(row.vars) === JSON.stringify({ officialDate: printed })));
    const outboxResponse = await app.inject({ url: path + "/alert-outbox", headers: headers() });
    assert.equal(outboxResponse.statusCode, 200, outboxResponse.body);
    const outbox = outboxResponse.json().items as { personId: string; state: string; channel: string; createdAt: string }[];
    assert.equal(new Set(outbox.map(row => row.createdAt)).size, 1, "same moment for everyone");
    assert.deepEqual(outbox.find(row => row.personId === ids.H2), { ...outbox.find(row => row.personId === ids.H2), channel: "CALL", state: "SUPPRESSED_PROTECTED" });
    assert.equal(outbox.find(row => row.personId === ids.H1)?.state, "PROVIDER_ACCEPTED", "provider acceptance is not delivery");
    const delivered = await app.inject({ method: "POST", url: "/v1/sms/FAKE/status", headers: { "x-lira-webhook-token": config.webhookToken },
      payload: { attemptToken: told.find(row => row.to === "+919845000001")!.attemptToken, status: "delivered" } });
    assert.equal(delivered.statusCode, 200, delivered.body);
    const afterDelivery = (await app.inject({ url: path + "/alert-outbox", headers: headers() })).json().items as { personId: string; state: string }[];
    assert.equal(afterDelivery.find(row => row.personId === ids.H1)?.state, "DELIVERED");

    // I09: the public index shows the printed name, village and date, and nothing about heirs.
    const index = (await app.inject({ url: "/v1/public/index?village=ka-demo&q=ramaiah" })).json();
    assert.deepEqual(index.items, [{ deceasedName: "Late K. Ramaiah", village: "ka-demo", noticeDate: printed }]);

    // T67/A13: an outcome that leaves out H3 is logged and every heir hears that it differs from the file.
    const outcome = await post("/official-alerts", await caseVersion(), "reviewer", { kind: "BHOOMI_OUTCOME", officialDateText: "20-02-2027", outcomeTokens: ["H1", "H2"], unlistedInOutcome: 1 });
    assert.equal(outcome.json().status, "OUTCOME_DIFFERS", outcome.body);
    assert(telephony.sms.slice(-2).every(row => row.templateId === "OUTCOME_DIFFERS_KN"));
    const leaves = await store.list<{ kind: string }>(orgPath("org-a") + "/logLeaves", { limit: 100 });
    assert.equal(leaves.filter(row => row.kind === "OUTCOME_DIFF").length, 1);
    // T68: a matching outcome is a plain outcome alert.
    assert.equal((await post("/official-alerts", await caseVersion(), "reviewer", { kind: "BHOOMI_OUTCOME", officialDateText: "21-02-2027", outcomeTokens: ["H1", "H2", "H3"] })).json().status, "ALERTS_QUEUED");
    assert.equal((await post("/official-alerts", await caseVersion(), "operator", { kind: "CHARGE_DETECTED", officialDateText: "x" })).statusCode, 403, "only a reviewer enters official events");
  } finally { await app.close(); }
});

test("M7 old valuation routes answer 410; borrow first step and sell checks over HTTP", async () => {
  const { app, path, version } = await setup();
  try {
    assert.equal((await app.inject({ method: "POST", url: path + "/valuation/evaluate", headers: headers(version), payload: {} })).statusCode, 410);
    assert.equal((await app.inject({ url: path + "/valuations/abc", headers: headers() })).statusCode, 410);
    assert.deepEqual((await app.inject({ url: path + "/borrow/first-step", headers: headers() })).json(), { step: "NOT_BORROW", skipPacket: false });
    const farm = await app.inject({ method: "POST", url: endpoint + "/cases", headers: headers(),
      payload: { goal: "borrow", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "test-v1", loanAmountPaise: "15000000", loanPurpose: "AGRICULTURE" } });
    assert.equal(farm.statusCode, 201, farm.body);
    const farmPath = endpoint + "/cases/" + farm.json().id;
    assert.equal((await app.inject({ url: farmPath + "/borrow/first-step", headers: headers() })).json().step, "COLLATERAL_FREE_FARM_LOAN");
    const packet = await app.inject({ method: "POST", url: farmPath + "/proposals", headers: headers(farm.json().version),
      payload: { kind: "ISSUE_PACKET", audience: "APPLICANT_PRINT", questionCode: "ASK_LENDER_REQUIREMENTS" } });
    assert.equal(packet.json().error?.code, "NO_LAND_PACKET_NEEDED", packet.body);
  } finally { await app.close(); }
});

test("M8 T81 gateway: five agents give schema-valid JSON on fixtures, gates fail closed, no personal data leaves", async () => {
  const sent: AgentRequest[] = [];
  const spy: AgentTransport = { kind: "FIXTURE", async chat(request) { sent.push(request); return new FixtureAgentTransport().chat(request); } };
  const core = new Core({ ...config, ai: { ...config.ai, perCase: 6 } }, new MemoryStore());
  const gateway = new AiGateway(core, spy);
  const scope = { org: "org-a", caseId: "c1" };
  const payloads = {
    doc_reader_assist: { sourceKind: "RTC", pageIndex: 0, expectedFields: ["PARCEL"], ocrLines: [{ lineNo: 1, text: "Sy No 42/2A, phone 9845000001" }, { lineNo: 2, text: "  " }] },
    objector: { persons: [{ token: "H1", alive: "REPORTED_DECEASED", protected: false }], flags: [{ kind: "POSSIBLE_MISSING_HEIR", persons: ["H1"] }] },
    referral_drafter: { purpose: "OBJECTION_DRAFT", heirWords: "My brother was left out", personToken: "H2" },
    staff_explainer: { state: "INCOMPLETE", reasons: ["HEIR_IN_PROGRESS:H2", "OPEN_QUESTION:WILL"] },
    script_checker: { templateId: "t1", lang: "en", text: "DPDP notice. Do you agree to the transfer? STOP to stop.", intendedUse: "HEADSUP" },
  } as const;
  for (const agent of agentKeys) {
    const result = await gateway.call(agent, scope, payloads[agent]);
    assert.equal(result.valid, true, agent);
    assert.equal(result.inputSha.length, 64);
  }
  const call = (agent: string) => sent.find(row => row.agentKey === agent)!;
  assert.doesNotMatch(call("doc_reader_assist").message, /9845000001/, "phone numbers are blanked before sending");
  assert.match(call("doc_reader_assist").userId, /^lira-EMULATOR-[a-f0-9]{16}$/);
  assert.notEqual(call("objector").sessionId, call("staff_explainer").sessionId);
  const logged = await core.store.list<Record<string, unknown>>(orgPath("org-a") + "/aiCalls", { limit: 20 });
  assert.equal(logged.length, 5);
  assert(logged.every(row => !JSON.stringify(row).includes("brother")), "the call log keeps hashes, never content");
  // Budget: fail closed with 429.
  await gateway.call("staff_explainer", scope, payloads.staff_explainer);
  await assert.rejects(gateway.call("staff_explainer", scope, payloads.staff_explainer), (error: LiRAError) => error.status === 429);
  // Bad input, unknown agent, protected person.
  await assert.rejects(new AiGateway(core, spy).call("script_checker", { org: "org-a", caseId: "c2" }, { templateId: "t" }), (error: LiRAError) => error.code === "INVALID_AI_INPUT");
  await assert.rejects(new AiGateway(core, spy).call("lira_admin" as never, scope, {}), (error: LiRAError) => error.code === "AGENT_NOT_ALLOWED");
  await assert.rejects(new AiGateway(core, spy).call("objector", { org: "org-a", caseId: "c3" }, { persons: [{ token: "H2", protected: true }] }), (error: LiRAError) => error.code === "PROTECTED_PERSON_IN_AI_INPUT");
  // An answer outside the schema, or with a banned phrase, is recorded as invalid and never returned.
  const odd = (answer: unknown): AgentTransport => ({ kind: "FIXTURE", async chat() { return typeof answer === "string" ? answer : JSON.stringify(answer); } });
  for (const answer of [{ findings: [{ code: "YOU_WILL_GET_HALF", persons: [], explanation: "x", kbRefs: [] }] }, "not json",
    { findings: [{ code: "OTHER", persons: ["H1"], explanation: "Your share is one half", kbRefs: [] }] }]) {
    const result = await new AiGateway(core, odd(answer)).call("objector", { org: "org-a", caseId: "c4" }, payloads.objector);
    assert.deepEqual([result.valid, result.output], [false, null]);
  }
  // Gates: desk mode and any live transport need the approval flag; with it a fixture call works.
  const desk = new Core({ ...config, mode: "AUTHORIZED_DESK" }, new MemoryStore());
  await assert.rejects(new AiGateway(desk, new FixtureAgentTransport()).call("staff_explainer", scope, payloads.staff_explainer), (error: LiRAError) => error.code === "AI_NOT_APPROVED");
  await assert.rejects(new AiGateway(core, { kind: "LYZR", chat: async () => "{}" }).call("staff_explainer", scope, payloads.staff_explainer), (error: LiRAError) => error.code === "AI_NOT_APPROVED");
  const approved = new Core({ ...config, mode: "AUTHORIZED_DESK", ai: { ...config.ai, realDataApproved: true } }, new MemoryStore());
  assert.equal((await new AiGateway(approved, new FixtureAgentTransport()).call("staff_explainer", scope, payloads.staff_explainer)).valid, true);
  assert.throws(() => loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", LIRA_AI_REAL_DATA_APPROVED: "true" }), /Authorized desk AI approval/);
});

test("M8 objector suggestion, human decision, flags, and two-person script publishing over HTTP", async () => {
  const ctx = await setup();
  const { app, path, version } = ctx;
  const post = (url: string, v: number | undefined, seat: keyof typeof seats, payload: object = {}) => app.inject({ method: "POST", url, headers: headers(v, seat), payload });
  const caseVersion = async () => (await app.inject({ url: path, headers: headers() })).json().version as number;
  try {
    await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "M", { alive: "REPORTED_DECEASED" }), member("H3", "CHILD", "F")], { H1: "9845000001" });
    assert.equal((await post(path + "/assign", await caseVersion(), "admin", { staff: ["operator", "reviewer"] })).statusCode, 200);
    assert.equal((await post(path + "/ai-suggestions", await caseVersion(), "operator", { agent: "objector" })).statusCode, 403, "objector is for reviewers");
    const made = await post(path + "/ai-suggestions", await caseVersion(), "reviewer", { agent: "objector" });
    assert.equal(made.statusCode, 201, made.body);
    assert.equal(made.json().status, "SUGGESTED");
    const listed = (await app.inject({ url: path + "/ai-suggestions", headers: headers() })).json().items as { id: string; output: { findings: { code: string; persons: string[] }[] } }[];
    assert.deepEqual(listed[0]!.output.findings.map(row => [row.code, row.persons]), [["PREDECEASED_BRANCH_UNASKED", ["H2"]]]);
    const flagsBefore = (await app.inject({ url: path + "/rules", headers: headers() })).json().flags.length;
    const accepted = await post(path + "/ai-suggestions/" + listed[0]!.id + "/decision", await caseVersion(), "central", { accept: true });
    assert.equal(accepted.json().status, "ACCEPTED", accepted.body);
    const flags = (await app.inject({ url: path + "/rules", headers: headers() })).json().flags as { kind: string; raisedBy: string }[];
    assert.equal(flags.length, flagsBefore + 1);
    assert.deepEqual(flags.find(row => row.raisedBy === "OBJECTOR_AGENT")?.kind, "POSSIBLE_MISSING_HEIR");
    assert.equal((await post(path + "/ai-suggestions/" + listed[0]!.id + "/decision", await caseVersion(), "central", { accept: false })).statusCode, 409, "decided once");
    assert.equal((await post(path + "/ai-suggestions", await caseVersion(), "operator", { agent: "staff_explainer" })).json().status, "SUGGESTED");

    // A protected heir keeps the whole family away from the AI.
    const people = (await app.inject({ url: path + "/persons", headers: headers() })).json().items as { id: string; displayToken: string }[];
    await post(path + "/persons/" + people.find(row => row.displayToken === "H3")!.id + "/protect", await caseVersion(), "safety");
    const refused = await post(path + "/ai-suggestions", await caseVersion(), "reviewer", { agent: "objector" });
    assert.equal(refused.statusCode, 422);
    assert.equal(refused.json().error.code, "PROTECTED_PERSON_IN_AI_INPUT");

    // V4: stage with lint, a different reviewer publishes.
    const script = { scriptId: "headsup-kn", lang: "kn", channel: "SMS", intendedUse: "HEADSUP", text: "DPDP notice: LIRA is free. Call {number} about the land notice. STOP to stop." };
    const bad = await post(endpoint + "/scripts", undefined, "central", { ...script, scriptId: "bad-one", text: "Do you agree to the transfer?" });
    assert.equal(bad.json().status, "SCRIPT_REJECTED_BY_LINT");
    assert.equal((await post(endpoint + "/scripts/bad-one/publish", undefined, "safety", { version: 1 })).statusCode, 422, "a rejected template cannot be published");
    const staged = await post(endpoint + "/scripts", undefined, "central", script);
    assert.equal(staged.statusCode, 201, staged.body);
    assert.equal(staged.json().status, "SCRIPT_STAGED");
    assert.equal((await post(endpoint + "/scripts/headsup-kn/publish", undefined, "central", { version: 1 })).json().error.code, "SECOND_PERSON_REQUIRED");
    assert.equal((await post(endpoint + "/scripts/headsup-kn/publish", undefined, "safety", { version: 1 })).json().status, "SCRIPT_PUBLISHED");
    const published = (await app.inject({ url: endpoint + "/scripts", headers: headers() })).json().items;
    assert.deepEqual(published.map((row: { scriptId: string; version: number }) => [row.scriptId, row.version]), [["headsup-kn", 1]]);
    void version;
  } finally { await app.close(); }
});

test("M9 institutional billing, signed callbacks, renewal and neutral-fund ledger", async () => {
  const links: string[] = [];
  let providerFails = false;
  const razorpay: PaymentsPort = { provider: "RAZORPAY", async createLink(input) { links.push(input.amountPaise); if (providerFails) throw new Error("timeout"); return { providerRef: "plink_" + links.length, url: "https://pay.example/x", paid: false }; } };
  const ctx = await setup(config, new MemoryStore(), { payments: razorpay });
  const { app, telephony, time, drain, path } = ctx;
  const post = (url: string, version: number | undefined, seat: keyof typeof seats, payload: object = {}) => app.inject({ method: "POST", url, headers: headers(version, seat), payload });
  const caseVersion = async (base = path) => (await app.inject({ url: base, headers: headers() })).json().version as number;
  try {
    const phone = new MockPhone(app, telephony, config.webhookToken, { "+919845000001": "CONFIRMS", "+919845000002": "NO_ANSWER" });
    const { ids } = await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F"), member("H3", "CHILD", "F", { elderly: true, ownPhone: false })],
      { H1: "9845000001", H2: "9845000002" });
    await drain(plusMinutes(time.now, 2 * 1440), phone);
    const before = JSON.stringify(await outreachRows(ctx));

    // Families pay nothing. Each case receives at most one programme invoice.
    assert.equal((await post(path + "/payments", await caseVersion(), "operator")).statusCode, 410);
    const created = await post(path + "/institutional-billing", await caseVersion(), "operator", { model: "PROGRAMME", payerId: "programme-a" });
    assert.equal(created.statusCode, 201, created.body);
    assert.equal((await post(path + "/institutional-billing", await caseVersion(), "operator", { model: "PROGRAMME", payerId: "programme-a" })).statusCode, 409);
    const state = async () => (await app.inject({ url: path + "/institutional-billing", headers: headers() })).json().assignment;
    assert.equal((await state()).familyPaise, 0);
    assert.equal((await state()).amountPaise, 20000);
    assert.equal((await post(path + "/institutional-billing/collect", await caseVersion(), "operator")).statusCode, 403);
    assert.equal((await post(path + "/institutional-billing/collect", await caseVersion(), "central")).statusCode, 200);
    assert.deepEqual(links, ["20000"]);
    assert.equal((await state()).state, "PENDING");
    const event = JSON.stringify({ event: "payment_link.paid", payload: { payment_link: { entity: { id: "plink_1" } } } });
    const sign = (body: string) => createHmac("sha256", config.payments.webhookSecret).update(body).digest("hex");
    const send = (body: string, signature: string) => app.inject({ method: "POST", url: "/v1/payments/razorpay/webhook", headers: { "content-type": "application/json", "x-razorpay-signature": signature }, payload: body });
    assert.equal((await send(event, "00".repeat(32))).statusCode, 401);
    assert.equal((await send(event, sign(event))).statusCode, 200);
    assert.equal((await send(event, sign(event))).statusCode, 200);
    assert.equal((await state()).state, "PAID");
    assert.equal(JSON.stringify(await outreachRows(ctx)), before);

    const branch1 = await newCase(app);
    const branch2 = await newCase(app);
    const bill = async (base: string) => post(base + "/institutional-billing", await caseVersion(base), "operator", { model: "BRANCH", payerId: "branch-a" });
    assert.equal((await bill(branch1.path)).json().status, "INVOICE_RECORDED");
    assert.equal((await bill(branch2.path)).json().status, "INVOICE_REUSED");
    const branch = (await app.inject({ url: branch1.path + "/institutional-billing", headers: headers() })).json().assignment;
    assert.equal(branch.amountPaise, 500000);
    time.now = "2027-01-02T10:00:00.000Z";
    const job = () => app.inject({ method: "POST", url: "/v1/internal/jobs/institutional-billing", headers: { "x-lira-webhook-token": config.webhookToken }, payload: { org: "org-a" } });
    assert.equal((await job()).json().size, 1);
    assert.equal((await job()).json().size, 0);
    assert.equal((await post(branch1.path + "/institutional-billing/subscription", await caseVersion(branch1.path), "operator", { active: false })).statusCode, 403);
    assert.equal((await post(branch1.path + "/institutional-billing/subscription", await caseVersion(branch1.path), "central", { active: false })).statusCode, 200);
    time.now = "2027-02-02T10:00:00.000Z";
    assert.equal((await job()).json().size, 0);
    const stoppedBranchCase = await newCase(app);
    assert.equal((await bill(stoppedBranchCase.path)).statusCode, 409);
    assert.equal((await post(branch1.path + "/institutional-billing/subscription", await caseVersion(branch1.path), "central", { active: true })).statusCode, 200);
    assert.equal((await job()).json().size, 1);
    time.now = "2027-04-02T10:00:00.000Z";
    assert.equal((await job()).json().size, 2, "catch up missed active months");
    assert.equal((await job()).json().size, 0);
    const history = await app.inject({ url: branch1.path + "/institutional-billing/history", headers: headers() });
    assert.equal(history.statusCode, 200, history.body);
    assert.deepEqual(history.json().items.map((item: { period: string }) => item.period), ["2027-04", "2027-03", "2027-02", "2027-01", "2026-12"]);
    const other = await newCase(app);
    assert.equal((await post(other.path + "/institutional-billing", await caseVersion(other.path), "operator", { model: "PROGRAMME", payerId: "other" })).statusCode, 201);
    assert.equal((await post(other.path + "/institutional-billing/collect", await caseVersion(other.path), "central", { invoiceId: history.json().items[0].id })).statusCode, 422);
    const januaryId = history.json().items.find((item: { period: string }) => item.period === "2027-01").id as string;
    assert.equal((await post(branch1.path + "/institutional-billing/collect", await caseVersion(branch1.path), "central", { invoiceId: januaryId })).statusCode, 200);
    const updatedHistory = (await app.inject({ url: branch1.path + "/institutional-billing/history", headers: headers() })).json().items;
    assert.equal(updatedHistory.find((item: { id: string }) => item.id === januaryId).state, "PENDING");
    time.now = "2026-12-11T10:00:00.000Z";

    const uncertain = await newCase(app);
    assert.equal((await post(uncertain.path + "/institutional-billing", await caseVersion(uncertain.path), "operator", { model: "PROGRAMME", payerId: "programme-a" })).statusCode, 201);
    providerFails = true;
    assert.equal((await post(uncertain.path + "/institutional-billing/collect", await caseVersion(uncertain.path), "central")).statusCode, 503);
    assert.equal((await post(uncertain.path + "/institutional-billing/collect", await caseVersion(uncertain.path), "central")).statusCode, 409);
    assert.equal((await post(uncertain.path + "/institutional-billing/reconcile", await caseVersion(uncertain.path), "operator", { result: "NOT_CREATED", reference: "provider-check" })).statusCode, 403);
    assert.equal((await post(uncertain.path + "/institutional-billing/reconcile", await caseVersion(uncertain.path), "central", { result: "NOT_CREATED", reference: "provider-check" })).statusCode, 200);
    providerFails = false;
    assert.equal((await post(uncertain.path + "/institutional-billing/collect", await caseVersion(uncertain.path), "central")).statusCode, 200);

    // B05: a verified visit and letters accrue to the neutral fund, once, never to the applicant.
    const rows = await outreachRows(ctx);
    const visit = rows.H3!.attempts!.find(row => row.channel === "IN_PERSON")!;
    const visited = await post(path + "/attempts/" + visit.id + "/visit", await caseVersion(), "operator", { found: true, geoHash: "tdr1w1", photoSha256: "a".repeat(64), heirCodeOk: true });
    assert.equal(visited.statusCode, 200, visited.body);
    assert.equal((await post(path + "/ledger/accrue", await caseVersion(), "operator")).statusCode, 403);
    const accrued = await post(path + "/ledger/accrue", await caseVersion(), "central");
    assert(accrued.json().count >= 1, accrued.body);
    assert.equal((await post(path + "/ledger/accrue", await caseVersion(), "central")).json().count, 0, "accrual is idempotent");
    const ledger = (await app.inject({ url: path + "/ledger", headers: headers(undefined, "central") })).json();
    assert(ledger.items.every((row: { payer: string }) => row.payer === "NEUTRAL_FUND"));
    assert.equal(ledger.items.filter((row: { kind: string }) => row.kind === "VERIFIED_VISIT").length, 1);
    assert.equal(ledger.totals.find((row: { operator: string }) => row.operator === "operator")?.amountPaise, "15000");
    void ids;
  } finally { await app.close(); }
});

test("M11 T61/R13/S13 Aadhaar masked before storage, DSR access and erasure, grievances and aggregate metrics", async () => {
  const { app, store, path, version } = await setup();
  try {
    // V11: a number typed into a stored source field is masked before it is saved.
    const uid = (await import("../packages/evidence/redact.js"));
    const first = "23456789012";
    const full = first + [..."0123456789"].find(check => uid.verhoeff(first + check))!;
    const source = await app.inject({ method: "POST", url: path + "/sources/manual", headers: headers(version), payload: { kind: "RTC", issuer: "Taluk office", reference: "RTC " + full,
      issuedOn: "2026-11-01", dateText: "1 Nov 2026", version: "v1", pages: 1, attested: true } });
    assert.equal(source.statusCode, 201, source.body);
    const listed = (await app.inject({ url: path + "/sources", headers: headers() })).body;
    assert(!listed.includes(full) && listed.includes("XXXXXXXX" + full.slice(8)));

    // A listed heir with a stored number.
    const people = [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F")];
    const intake = await app.inject({ method: "POST", url: path + "/family/intake", headers: headers(source.json().version), payload: { deceasedSex: "M", people } });
    assert.equal(intake.statusCode, 201, intake.body);
    const caseId = path.split("/").pop()!;
    const current = intake.json().version as number;
    const ids = Object.fromEntries(((await app.inject({ url: path + "/persons", headers: headers() })).json().items as { id: string; displayToken: string }[]).map(row => [row.displayToken, row.id])) as Record<string, string>;
    const added = await app.inject({ method: "POST", url: path + "/persons/" + ids.H2 + "/contacts", headers: headers(current), payload: { kind: "MOBILE", value: "9845022222", source: "APPLICANT" } });
    assert.equal(added.statusCode, 201, added.body);
    const org = endpoint;

    // Operators cannot open a data-rights request; central staff can.
    const body = (kind: string, extra: Record<string, unknown> = {}) => ({ kind, caseId, personId: ids.H2, ...extra });
    assert.equal((await app.inject({ method: "POST", url: org + "/dsr", headers: headers(undefined, "operator"), payload: body("ACCESS") })).statusCode, 403);
    const access = await app.inject({ method: "POST", url: org + "/dsr", headers: headers(undefined, "central"), payload: body("ACCESS") });
    assert.equal(access.statusCode, 201, access.body);
    assert.equal(access.json().status, "DSR_COMPLETED");
    const view = (await app.inject({ url: org + "/dsr/" + access.json().id, headers: headers(undefined, "central") })).json();
    assert.deepEqual([view.state, view.held.token, view.held.contactPointKinds, view.held.erased], ["COMPLETED", "H2", ["MOBILE"], false]);
    assert(Date.parse(view.dueBy) - Date.parse(view.receivedAt) === 90 * 86_400_000, "90-day clock");
    assert(!JSON.stringify(view).includes("9845022222"), "access shows what is held, not the number");
    // Correction waits for a reviewer, and can be closed once.
    const fix = await app.inject({ method: "POST", url: org + "/dsr", headers: headers(undefined, "central"), payload: body("CORRECTION", { note: "Sex recorded wrongly. UID " + full }) });
    assert.equal(fix.json().status, "DSR_RECEIVED");
    assert.equal((await app.inject({ method: "POST", url: org + "/dsr/" + fix.json().id + "/close", headers: headers(undefined, "central"), payload: { resolution: "CORRECTED" } })).statusCode, 200);
    assert.equal((await app.inject({ method: "POST", url: org + "/dsr/" + fix.json().id + "/close", headers: headers(undefined, "central"), payload: { resolution: "CORRECTED" } })).statusCode, 422);
    assert(!JSON.stringify(await store.list(orgPath("org-a") + "/dsr", { limit: 10 })).includes(full), "the note is masked too");
    // Erasure: numbers go, the person stays listed as erased.
    const erase = await app.inject({ method: "POST", url: org + "/dsr", headers: headers(undefined, "central"), payload: body("ERASURE") });
    assert.equal(erase.json().status, "DSR_COMPLETED");
    assert.deepEqual(await store.list(orgPath("org-a") + "/contactVault", { filters: [["personId", "==", ids.H2!]], limit: 5 }), []);
    const after = (await app.inject({ url: org + "/dsr/" + access.json().id, headers: headers(undefined, "central") })).json();
    assert.deepEqual([after.held.contactPointKinds, after.held.erased], [[], true]);
    assert.equal((await app.inject({ method: "POST", url: org + "/dsr", headers: headers(undefined, "central"), payload: { ...body("ACCESS"), personId: "missing-person" } })).statusCode, 404);

    // Grievances, then metrics with no personal data.
    assert.equal((await app.inject({ method: "POST", url: org + "/grievances", headers: headers(undefined, "operator"), payload: { channel: "DESK", category: "NO_CONTACT", note: "no call " + full } })).statusCode, 201);
    assert.equal((await app.inject({ method: "POST", url: org + "/grievances", headers: headers(undefined, "central"), payload: { channel: "LINE", category: "FEE" } })).statusCode, 201);
    assert.equal((await app.inject({ method: "POST", url: org + "/grievances", headers: headers(undefined, "witness"), payload: { channel: "LINE", category: "FEE" } })).statusCode, 403);
    assert(!JSON.stringify(await store.list(orgPath("org-a") + "/grievances", { limit: 10 })).includes(full));
    assert.equal((await app.inject({ url: org + "/ops/metrics", headers: headers(undefined, "operator") })).statusCode, 403);
    const metrics = (await app.inject({ url: org + "/ops/metrics", headers: headers(undefined, "central") })).json();
    assert.deepEqual([metrics.heirsListed, metrics.grievancesOpen, metrics.complaintsByCategory], [1, 2, { NO_CONTACT: 1, FEE: 1 }]);
    assert.equal(metrics.reachBySex.F.people, 1);
    assert(!JSON.stringify(metrics).match(/H2|98450|org-a|id0000/), "aggregates only");
  } finally { await app.close(); }
});

test("R13 evidence is kept three years past the mutation outcome, heirs get 48 hours' notice, and the purge covers v2 data", async () => {
  const ctx = await setup();
  const { app, store, telephony, time, path } = ctx;
  try {
    const caseId = path.split("/").pop()!;
    const casePathOf = orgPath("org-a") + "/cases/" + caseId;
    const { ids } = await family(ctx, [member("H1", "CHILD", "M", { isApplicant: true }), member("H2", "CHILD", "F")], { H1: "9845000001", H2: "9845000002" });
    await ctx.drain(plusMinutes(time.now, 60));
    // Close the file 40 days ago so only the v2 rules stand between it and deletion.
    const close = () => store.transaction(async tx => {
      const row = await tx.get<Record<string, unknown>>(casePathOf);
      tx.put(casePathOf, { ...row!, stage: "CLOSED", closedAt: "2026-10-01T00:00:00.000Z" });
    });
    await close();
    const run = async (payload: Record<string, unknown>) =>
      app.inject({ method: "POST", url: endpoint + "/retention/runs", headers: headers(undefined, "admin"), payload: { caseId, ...payload } });
    const attempts = await store.list<{ id: string }>(casePathOf + "/attempts", { limit: 50 });
    assert(attempts.length > 0);
    assert.equal((await run({ mode: "DRY_RUN" })).json().error.code, "NOTICE_EVIDENCE_RETAINED", "no mutation outcome recorded yet");
    await store.transaction(async tx => tx.put(casePathOf, { ...(await tx.get<Record<string, unknown>>(casePathOf))!, mutationCertifiedAt: "2025-01-01T00:00:00.000Z" }));
    assert.equal((await run({ mode: "DRY_RUN" })).json().error.code, "NOTICE_EVIDENCE_RETAINED", "under three years");
    await store.transaction(async tx => tx.put(casePathOf, { ...(await tx.get<Record<string, unknown>>(casePathOf))!, mutationCertifiedAt: "2023-01-01T00:00:00.000Z" }));

    // A heir whose pre-consent SMS is used up gets a letter instead (V9), so only the template is asserted.
    const smsBefore = telephony.sms.length;
    const plan = await run({ mode: "DRY_RUN" });
    assert.equal(plan.statusCode, 200, plan.body);
    assert.equal(plan.json().count, 2, "both listed heirs are told");
    assert(telephony.sms.slice(smsBefore).every(row => row.templateId === "RETENTION_NOTICE_KN"));
    assert.equal((await run({ mode: "EXECUTE", planId: plan.json().id })).json().error.code, "RETENTION_NOTICE_PERIOD");
    time.now = plusMinutes(time.now, 49 * 60);
    const done = await run({ mode: "EXECUTE", planId: plan.json().id });
    assert.equal(done.json().status, "PURGED", done.body);
    assert.equal(await store.get(casePathOf + "/heirs/family"), undefined);
    assert.equal(await store.get(casePathOf + "/heirs/rules"), undefined);
    for (const name of ["persons", "statements", "attempts", "consents", "flags"]) {
      assert.deepEqual(await store.list(casePathOf + "/" + name, { limit: 5 }), [], name);
    }
    assert.deepEqual(await store.list(orgPath("org-a") + "/contactVault", { filters: [["personId", "==", ids.H2!]], limit: 5 }), []);
    assert.equal(await store.get(casePathOf), undefined);
  } finally { await app.close(); }
});

test("S13 anomalies: one number on three files and an operator with a high not-reached rate, without numbers or names", async () => {
  const { app, store } = await setup();
  try {
    await store.transaction(async tx => {
      for (const kase of ["c1", "c2", "c3"]) tx.put(orgPath("org-a") + "/contactVault/p-" + kase, { id: "p-" + kase, caseId: kase, lookupHmac: "same" });
      tx.put(orgPath("org-a") + "/contactVault/p-other", { id: "p-other", caseId: "c1", lookupHmac: "once" });
      tx.put(orgPath("org-a") + "/cases/c1", { id: "c1", assigned: ["operator", "reviewer"] });
      for (let n = 0; n < 6; n++) tx.put(orgPath("org-a") + "/cases/c1/persons/x" + n, { id: "x" + n, isApplicant: false, contactStatus: n < 4 ? "NOT_REACHED_NOT_INFORMED" : "HEARD_CONFIRMED" });
    });
    const view = (uid: keyof typeof seats) => app.inject({ url: endpoint + "/ops/anomalies", headers: headers(undefined, uid) });
    assert.equal((await view("operator")).statusCode, 403);
    const found = (await view("central")).json();
    assert.deepEqual(found, { sharedNumbers: [{ caseIds: ["c1", "c2", "c3"] }], operators: [{ uid: "operator", people: 6, notReached: 4 }] });
  } finally { await app.close(); }
});
