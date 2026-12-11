import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { LocalContactKeys } from "../apps/api/adapters/keys.js";
import { MemoryTaskQueue } from "../apps/api/adapters/tasks.js";
import { FakeTelephony } from "../apps/api/adapters/telephony/fake.js";
import { MockPhone, type Persona } from "../apps/mock-phone/index.js";
import { orgPath } from "../apps/api/core.js";
import { headMessage } from "../apps/api/translog.js";
import { verifyInclusion } from "../packages/domain/translog.js";
import { verify } from "node:crypto";
import { LiRAError } from "../packages/contracts/errors.js";
import { MemoryStore, type Transaction } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";

const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const endpoint = "/v1/orgs/org-a";
const seats = { operator: "OPERATOR", central: "CENTRAL_REVIEWER", safety: "SAFETY_LEAD", admin: "ADMIN", witness: "WITNESS" } as const;
const tokenOf = (uid: string) => "synthetic-" + uid + "-token-aaaaaaaaaaaaaaaaaaaa";
let key = 0;
const headers = (version?: number, uid: keyof typeof seats = "operator") => ({ authorization: "Bearer " + tokenOf(uid),
  "idempotency-key": "v2-test-key-" + String(++key).padStart(4, "0"), ...(version ? { "if-match": '"v' + version + '"' } : {}) });

async function setup(override = config, store = new MemoryStore()) {
  const time = { now: "2026-12-09T10:00:00.000Z" };
  const telephony = new FakeTelephony(override.webhookToken);
  const tasks = new MemoryTaskQueue();
  await store.transaction(async tx => {
    for (const [uid, role] of Object.entries(seats)) tx.put(orgPath("org-a") + "/members/" + uid, { uid, role, active: true });
    tx.put(orgPath("org-a") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("org-a") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
  });
  let n = 0;
  const app = await buildApp({ store, rate: 2000, config: override, telephony, tasks, clock: () => time.now, ids: () => "id" + String(++n).padStart(6, "0"),
    auth: { async verify(value) {
      const uid = Object.keys(seats).find(seat => tokenOf(seat) === value);
      if (!uid) throw new LiRAError(401, "UNAUTHENTICATED");
      return uid;
    } } });
  const made = await app.inject({ method: "POST", url: endpoint + "/cases", headers: headers(),
    payload: { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "test-v1" } });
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
    assert.deepEqual(rules.contactList.map((row: { token: string }) => row.token).sort(), ["H1", "H3", "H4"]);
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
