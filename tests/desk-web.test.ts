import { createHmac } from "node:crypto";
import { TwilioTelephony, twiml } from "../apps/api/adapters/telephony/twilio.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { request as httpRequest } from "node:http";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createDesk } from "../apps/desk-web/server.js";
import type { Accounts } from "../apps/desk-web/accounts.js";
import { AiGateway, LyzrAgentTransport } from "../apps/api/ai/gateway.js";
import { BolnaTelephony, callSteps, finishedCall } from "../apps/api/adapters/telephony/bolna.js";
import type { Core } from "../apps/api/core.js";
import { loadConfig } from "../apps/api/config.js";
import { orgPath } from "../apps/api/core.js";
import { LiRAError } from "../packages/contracts/errors.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";

const seats = ["operator", "reviewer", "central", "safety", "admin", "partner"] as const;
type Seat = typeof seats[number];
const people = new Map<string, string>(); // email → uid
const resets: string[] = [];
const accounts: Accounts = {
  async signIn(email, password) { if (password !== "right-password") throw new LiRAError(401, "SIGN_IN_FAILED"); return token(email.split("@")[0]!); },
  async sendReset(email) { resets.push(email); },
  async claim(email) { if (!people.has(email)) people.set(email, "uid-" + people.size); return people.get(email)!; },
  async uidFor(email) { return people.get(email); },
  async email(uid) { return [...people].find(entry => entry[1] === uid)?.[0] ?? ""; },
};
const roles: Record<Seat, string> = { operator: "OPERATOR", reviewer: "REVIEWER", central: "CENTRAL_REVIEWER", safety: "SAFETY_LEAD", admin: "ADMIN", partner: "DLSA_PARTNER" };
const token = (seat: string) => "synthetic-" + seat + "-token-aaaaaaaaaaaaaaaaaaaa";
const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test("web desk: the heir journey, role limits and no full phone numbers", async () => {
  const store = new MemoryStore();
  await store.transaction(async tx => {
    for (const seat of seats) tx.put(orgPath("lira-demo") + "/members/demo-" + seat, { uid: "demo-" + seat, role: roles[seat], active: true });
    tx.put(orgPath("lira-demo") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("lira-demo") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack(day(-1), day(365)));
  });
  const desk = await createDesk({ config, store, accounts,
    auth: { async verify(value) { const seat = seats.find(item => token(item) === value); if (!seat) throw new LiRAError(401, "UNAUTHENTICATED"); return "demo-" + seat; } } });
  await new Promise<void>(resolve => desk.server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + (desk.server.address() as AddressInfo).port;
  assert.equal((await fetch(origin + "/api/health")).status, 200, "hosting health check must bypass static file routing");
  const seen: string[] = [];
  const call = async (seat: Seat, path: string, body?: object, version?: number, expected = 0) => {
    const response = await fetch(origin + path, { method: body ? "POST" : "GET", headers: { authorization: "Bearer " + token(seat),
      ...(body ? { "content-type": "application/json", "idempotency-key": randomUUID() } : {}), ...(version ? { "if-match": '"v' + version + '"' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text();
    seen.push(text);
    if (expected) assert.equal(response.status, expected, path + " " + text);
    else assert(response.status < 300, path + " " + response.status + " " + text);
    return JSON.parse(text);
  };
  try {
    assert.equal((await fetch(origin + "/..%2f..%2fbackend%2fpackage.json")).status, 404);
    const orgUrl = "/v1/orgs/lira-demo";
    const made = await call("operator", orgUrl + "/cases", { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" });
    const path = orgUrl + "/cases/" + made.id;
    const version = async (seat: Seat = "operator") => (await call(seat, path + "/readiness")).version as number;
    await call("admin", path + "/assign", { staff: ["demo-operator", "demo-reviewer"] }, made.version);
    const person = (name: string, sex: string, isApplicant = false) => ({ token: name, kin: "CHILD", sex, alive: "ALIVE", label: "child", minor: false, isApplicant, language: "kn", ownPhone: true, elderly: false });
    await call("operator", path + "/family/intake", { deceasedSex: "M", people: [person("H1", "M", true), person("H2", "F"), person("H3", "M")] }, await version());
    await call("operator", path + "/family/answers", { religion: "HINDU" }, await version());
    const ids = Object.fromEntries(((await call("operator", path + "/persons")).items as { id: string; displayToken: string }[]).map(row => [row.displayToken, row.id]));
    for (const [name, value] of [["H1", "9845000001"], ["H2", "9845000002"], ["H3", "9845000003"]] as const) {
      await call("operator", path + "/persons/" + ids[name] + "/contacts", { kind: "MOBILE", value, source: "HEIR_SELF" }, await version());
      await call("operator", path + "/persons/" + ids[name] + "/contacts");
    }
    await call("operator", path + "/rules/run", {}, await version());
    await call("operator", path + "/outreach/start", {}, await version());
    assert((await call("operator", "/desk/calls", {})).calls > 0);
    await call("operator", path + "/outreach");

    // Two different people, in the right roles. The early submission goes stale when H3 changes and must not stick.
    await call("operator", path + "/submit-to-va", {}, await version());
    await call("operator", path + "/persons/" + ids.H3 + "/not-reached", {}, await version());
    await call("reviewer", path + "/persons/" + ids.H3 + "/not-reached", {}, await version(), 403);
    assert.equal((await call("central", path + "/persons/" + ids.H3 + "/not-reached", {}, await version("central"))).status, "NOT_REACHED_APPLIED");
    const waiting = (await call("central", path + "/approvals")).items as { kind: string; state: string; mine: boolean }[];
    assert(waiting.some(row => row.kind === "SUBMIT_TO_VA" && row.state === "PENDING" && !row.mine));
    assert((await call("central", orgUrl + "/cases")).items.length >= 1);
    await call("central", path + "/rules");
    await call("reviewer", path + "/submit-to-va", {}, await version(), 409);
    assert.equal((await call("operator", path + "/submit-to-va", {}, await version())).status, "SUBMIT_TO_VA_PROPOSED");
    await call("operator", path + "/submit-to-va", {}, await version(), 403);
    assert.equal((await call("reviewer", path + "/submit-to-va", {}, await version())).status, "SUBMIT_TO_VA_APPLIED");
    assert.equal((await call("operator", path + "/institutional-billing", { model: "PROGRAMME", payerId: "demo-programme" }, await version())).status, "INVOICE_RECORDED");
    assert.equal((await call("operator", path + "/institutional-billing")).assignment.familyPaise, 0);
    assert.equal((await call("central", path + "/institutional-billing/collect", {}, await version("central"))).status, "INVOICE_CREATING");
    assert.equal((await call("operator", path + "/institutional-billing")).assignment.state, "PAID");

    await call("operator", orgUrl + "/grievances", { channel: "DESK", category: "FEE" });
    const dsr = await call("central", orgUrl + "/dsr", { kind: "ACCESS", caseId: made.id, personId: ids.H2 });
    await call("central", orgUrl + "/dsr/" + dsr.id);
    await call("operator", orgUrl + "/dsr/" + dsr.id, undefined, undefined, 403);
    await call("central", orgUrl + "/ops/metrics");
    await call("admin", orgUrl + "/log/heads", {});
    await call("central", path + "/evidence-pack");

    // Nothing the browser received holds a whole number.
    assert(!seen.some(text => /984500000\d/.test(text)));
    assert.equal((await fetch(origin + "/v1/internal/tasks", { method: "POST" })).status, 404);
    assert.equal((await fetch(origin + "/", { headers: { origin: "http://evil.test" } })).status, 403);
    // fetch() will not let a caller set Host, so ask with node:http.
    const rebound = await new Promise<number>((resolve, reject) => httpRequest(origin + "/", { headers: { host: "evil.test:80" } }, response => { response.resume(); resolve(response.statusCode!); }).on("error", reject).end());
    assert.equal(rebound, 403);
  } finally { await desk.close(); }
});

test("web desk text exists in both Kannada and English, without forbidden words", async () => {
  const { text } = await import(new URL("../frontend/src/i18n.ts", import.meta.url).href) as { text: Record<string, [string, string]> };
  for (const [key, [en, kn]] of Object.entries(text)) {
    assert(en && /[ಀ-೿]/.test(kn), key);
    assert(!/valuation|valuer|market value|your share is|agree to transfer|deadline is/i.test(en), key);
  }
});

const hostedEnv = { LIRA_MODE: "HOSTED_FIXTURE", FIREBASE_PROJECT_ID: "lira-test-project", LIRA_APPROVED_PROJECT_ID: "lira-test-project",
  LIRA_CURSOR_SECRET: "x".repeat(40), LIRA_HOST_ALLOWLIST: "lira.example", LIRA_ORIGIN_ALLOWLIST: "https://lira.example" };
const lyzrEnv = { LIRA_AI_SYNTHETIC_LIVE: "true", LIRA_LYZR_API_KEY: "test-key-not-real", LIRA_LYZR_AGENT_OBJECTOR: "a".repeat(24), LIRA_LYZR_AGENT_STAFF_EXPLAINER: "b".repeat(24) };

test("Razorpay fixture credentials accept test keys only", () => {
  const settings = { ...hostedEnv, LIRA_RAZORPAY_TEST_KEY_ID: "rzp_test_123456789", LIRA_RAZORPAY_TEST_KEY_SECRET: "synthetic-secret", LIRA_RAZORPAY_WEBHOOK_SECRET: "synthetic-webhook-secret" };
  assert.equal(loadConfig(settings).razorpayTest?.keyId, settings.LIRA_RAZORPAY_TEST_KEY_ID);
  assert.throws(() => loadConfig({ ...settings, LIRA_RAZORPAY_TEST_KEY_ID: "rzp_live_123456789" }), /test mode requires/);
  assert.throws(() => loadConfig({ ...settings, LIRA_RAZORPAY_WEBHOOK_SECRET: "" }), /test mode requires/);
  assert.throws(() => loadConfig({ ...settings, CI: "true" }));
});

test("billing scheduler checks its secret and does not run contact work", async () => {
  const secret = "billing-test-secret-00000000";
  const desk = await createDesk({ config: loadConfig({ ...hostedEnv, LIRA_CRON_SECRET: secret }), store: new MemoryStore(), accounts,
    auth: { async verify() { return "demo-operator"; } } });
  await new Promise<void>(resolve => desk.server.listen(0, "127.0.0.1", resolve));
  const port = (desk.server.address() as AddressInfo).port;
  const post = (key: string) => new Promise<{ status: number; payload: unknown }>((resolve, reject) => {
    const req = httpRequest({ port, host: "127.0.0.1", method: "POST", path: "/v1/internal/cron/billing",
      headers: { host: "lira.example", "x-cron-secret": key } }, response => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode!, payload: JSON.parse(Buffer.concat(chunks).toString()) }));
    });
    req.on("error", reject).end();
  });
  try {
    assert.equal((await post("wrong")).status, 401);
    const result = await post(secret);
    assert.equal(result.status, 200);
    assert.deepEqual(result.payload, { ran: 0, billing: { ok: true, size: 0 } });
  } finally { await desk.close(); }
});

test("web desk online: only its own host, and live agents only on fictional data", async () => {
  const desk = await createDesk({ config: loadConfig(hostedEnv), store: new MemoryStore(), accounts,
    auth: { async verify() { return "demo-operator"; } } });
  await new Promise<void>(resolve => desk.server.listen(0, "127.0.0.1", resolve));
  const port = (desk.server.address() as AddressInfo).port;
  const status = (headers: Record<string, string>) => new Promise<number>((resolve, reject) => {
    httpRequest({ port, host: "127.0.0.1", method: "POST", path: "/desk/login", headers }, response => { response.resume(); resolve(response.statusCode!); })
      .on("error", reject).end(JSON.stringify({ email: "operator@example.org", password: "right-password" }));
  });
  try {
    assert.equal(await status({ host: "lira.example", origin: "https://lira.example" }), 200);
    assert.equal(await status({ host: "evil.example" }), 403);
    assert.equal(await status({ host: "lira.example", origin: "https://evil.example" }), 403);
    const earlyPath = (path: string, host: string) => new Promise<number>((resolve, reject) =>
      httpRequest({ port, host: "127.0.0.1", method: "GET", path, headers: { host } }, response => { response.resume(); resolve(response.statusCode!); }).on("error", reject).end());
    assert.equal(await earlyPath("/pay/" + "a".repeat(32), "evil.example"), 403);
    assert.equal(await earlyPath("/desk/twilio/audio/" + "a".repeat(32) + ".wav", "evil.example"), 403);
  } finally { await desk.close(); }
  assert.equal(loadConfig({ ...hostedEnv, ...lyzrEnv }).ai.live?.agentIds.objector, "a".repeat(24));
  assert.throws(() => loadConfig({ ...hostedEnv, ...lyzrEnv, LIRA_LYZR_AGENT_OBJECTOR: "" }), /Lyzr requires/);
  assert.throws(() => loadConfig({ ...hostedEnv, ...lyzrEnv, CI: "true" }));
});

test("live agent answers pass the gate only when switched on, and are read through a code fence", async () => {
  const answer = { summaryEn: "One heir is not reached.", summaryKn: "ಒಬ್ಬ ವಾರಸುದಾರರು ಸಿಕ್ಕಿಲ್ಲ.", nextActions: [{ code: "SEND_LETTER", persons: ["H3"] }] };
  const fake = (async () => new Response(JSON.stringify({ response: "```json\n" + JSON.stringify(answer) + "\n```" }))) as typeof fetch;
  const gateway = (env: Record<string, string>) => new AiGateway({ config: loadConfig(env), store: new MemoryStore(), clock: () => new Date().toISOString(), ids: () => randomUUID() } as unknown as Core,
    new LyzrAgentTransport("test-key-not-real", fake), { staff_explainer: "b".repeat(24) });
  const scope = { org: "lira-demo", caseId: "case-1" };
  await assert.rejects(gateway(hostedEnv).call("staff_explainer", scope, {}), /AI_NOT_APPROVED/);
  const result = await gateway({ ...hostedEnv, ...lyzrEnv }).call("staff_explainer", scope, {});
  assert.equal(result.valid, true);
  assert.deepEqual(result.output, answer);
});

test("AI cache distinguishes configured agents and bounds streamed provider responses", async () => {
  const store = new MemoryStore();
  const core = { config: loadConfig({ ...hostedEnv, ...lyzrEnv }), store, clock: () => new Date().toISOString(), ids: () => randomUUID() } as unknown as Core;
  let calls = 0;
  const fake = (async () => {
    calls++;
    return new Response(JSON.stringify({ response: JSON.stringify({ mentions: [] }) }));
  }) as typeof fetch;
  const transport = new LyzrAgentTransport("test-key-not-real", fake);
  const scope = { org: "lira-demo", caseId: "case-1" };
  const first = new AiGateway(core, transport, { missing_heir: "a".repeat(24) });
  const second = new AiGateway(core, transport, { missing_heir: "b".repeat(24) });
  assert.equal((await first.upgrade("missing_heir", scope, { statement: "Another daughter" })).cached, false);
  assert.equal((await first.upgrade("missing_heir", scope, { statement: "Another daughter" })).cached, true);
  assert.equal((await second.upgrade("missing_heir", scope, { statement: "Another daughter" })).cached, false);
  assert.equal(calls, 2);

  let cancelled = false;
  const large = new LyzrAgentTransport("test", (async () => new Response(new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(20_000)); },
    cancel() { cancelled = true; },
  }))) as typeof fetch);
  await assert.rejects(large.chat({ agentKey: "missing_heir", agentId: "a", userId: "test", sessionId: "test", message: "{}" }, AbortSignal.timeout(5000)), /AI_RESPONSE_TOO_LARGE/);
  assert.equal(cancelled, true);
});

test("free-form voice transcripts are never sent to live AI", async () => {
  const core = { config: loadConfig({ ...hostedEnv, ...lyzrEnv }), store: new MemoryStore(), clock: () => new Date().toISOString(), ids: () => randomUUID() } as unknown as Core;
  let sent = false;
  const transport = new LyzrAgentTransport("test", (async () => { sent = true; return new Response("{}"); }) as typeof fetch);
  const gateway = new AiGateway(core, transport, { voice_triage: "a".repeat(24) });
  await assert.rejects(gateway.upgrade("voice_triage", { org: "lira-demo", caseId: "case-1" }, { sttTranscript: "My name is Kavya and I live in Mysuru" }), /AI_TRANSCRIPT_NOT_SUPPORTED/);
  assert.equal(sent, false);
});

test("real-case free text does not reach live AI agents", async () => {
  const base = loadConfig({ ...hostedEnv, ...lyzrEnv });
  const core = { config: { ...base, mode: "AUTHORIZED_DESK", ai: { ...base.ai, realDataApproved: true } }, store: new MemoryStore(), clock: () => new Date().toISOString(), ids: () => randomUUID() } as unknown as Core;
  let sent = false;
  const transport = new LyzrAgentTransport("test", (async () => { sent = true; return new Response("{}"); }) as typeof fetch);
  const gateway = new AiGateway(core, transport);
  for (const agent of ["doc_reader_assist", "referral_drafter", "script_checker"] as const) {
    await assert.rejects(gateway.call(agent, { org: "lira-demo", caseId: "case-1" }, {}), /AI_TRANSCRIPT_NOT_SUPPORTED/);
  }
  await assert.rejects(gateway.upgrade("missing_heir", { org: "lira-demo", caseId: "case-1" }, { statement: "My name is Kavya" }), /AI_TRANSCRIPT_NOT_SUPPORTED/);
  assert.equal(sent, false);
});

test("real calls go only to listed numbers, and only a confirmed read-back marks an heir heard", async () => {
  const sent: string[] = [];
  const fake = (async (_url: string, init: RequestInit) => { sent.push(String(init.body)); return new Response(JSON.stringify({ execution_id: "exec-1" })); }) as unknown as typeof fetch;
  const phone = new BolnaTelephony("t".repeat(32), { apiKey: "test", agentId: "agent-000001", allowed: ["+919845000001"] }, fake);
  await phone.startCall({ attemptToken: "a".repeat(32), to: "+919845000001", scriptVersion: "v1" });
  await phone.startCall({ attemptToken: "b".repeat(32), to: "+919845000002", scriptVersion: "v1" });
  assert.equal(sent.length, 1);
  assert.deepEqual(phone.live.map(call => call.status), ["queued", "not-allowed"]);
  const all = { General: { safe_to_talk: { objective: "yes" }, anyone_missing: { objective: "yes" }, anyone_wrong: "no", confirmed: "yes", consent: "no" } };
  assert.deepEqual(callSteps(all), [{ digits: "1" }, { digits: "2", spoken: true }, { digits: "1", spoken: true }, { digits: "1" }, { digits: "2" }]);
  assert.deepEqual(callSteps({ safe_to_talk: "yes", anyone_missing: "no", anyone_wrong: "unclear", confirmed: "yes" }), [{ digits: "1" }, { digits: "1", spoken: true }]);
  assert.deepEqual(callSteps({ safe_to_talk: "no" }), [{ digits: "9" }]);
  assert.deepEqual(callSteps(undefined), []);
  assert.throws(() => loadConfig({ ...hostedEnv, LIRA_BOLNA_API_KEY: "k", LIRA_BOLNA_AGENT_ID: "agent-000001" }), /Bolna requires/);
});

test("web desk with Bolna: a real call's answers reach the case", async () => {
  const store = new MemoryStore();
  await store.transaction(async tx => {
    tx.put(orgPath("lira-demo") + "/members/demo-operator", { uid: "demo-operator", role: "OPERATOR", active: true });
    tx.put(orgPath("lira-demo") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("lira-demo") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack(day(-1), day(365)));
  });
  const dialled: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (!url.startsWith("https://api.bolna.ai/")) return real(input, init);
    if (url.endsWith("/call")) { dialled.push(String(init!.body)); return new Response(JSON.stringify({ execution_id: "exec-" + dialled.length })); }
    return new Response(JSON.stringify({ status: "completed", extracted_data: { safe_to_talk: "yes", anyone_missing: "no", anyone_wrong: "no", confirmed: "yes", consent: "yes" } }));
  }) as typeof fetch;
  const desk = await createDesk({ store, accounts, auth: { async verify() { return "demo-operator"; } },
    config: loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
      LIRA_BOLNA_API_KEY: "test", LIRA_BOLNA_AGENT_ID: "agent-000001", LIRA_BOLNA_ALLOWED_NUMBERS: "9845000001" }) });
  await new Promise<void>(resolve => desk.server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + (desk.server.address() as AddressInfo).port;
  const call = async (path: string, body?: object, version?: number) => {
    const response = await real(origin + path, { method: body ? "POST" : "GET", headers: { authorization: "Bearer " + token("operator"),
      ...(body ? { "content-type": "application/json", "idempotency-key": randomUUID() } : {}), ...(version ? { "if-match": '"v' + version + '"' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    assert(response.status < 300, path + " " + response.status);
    return await response.json() as never;
  };
  try {
    const made = await call("/v1/orgs/lira-demo/cases", { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" }) as { id: string };
    const path = "/v1/orgs/lira-demo/cases/" + made.id;
    const version = async () => (await call(path + "/readiness") as { version: number }).version;
    const person = (name: string, sex: string) => ({ token: name, kin: "CHILD", sex, alive: "ALIVE", label: "child", minor: false, isApplicant: name === "H1", language: "kn", ownPhone: true, elderly: false });
    await call(path + "/family/intake", { deceasedSex: "M", people: [person("H1", "M")] }, await version());
    await call(path + "/family/answers", { religion: "HINDU" }, await version());
    const id = (await call(path + "/persons") as { items: { id: string }[] }).items[0]!.id;
    await call(path + "/persons/" + id + "/contacts", { kind: "MOBILE", value: "9845000001", source: "HEIR_SELF" }, await version());
    await call(path + "/rules/run", {}, await version());
    await call(path + "/outreach/start", {}, await version());
    assert.equal((await call("/desk/calls", {}) as { live: number }).live, 1);
    assert.equal(dialled.length, 1);
    const synced = await call("/desk/calls/sync", {}) as { pending: unknown[]; finished: string[] };
    assert.deepEqual([synced.pending, synced.finished], [[], ["completed"]]);
    const heard = (await call(path + "/persons") as { items: { heardAt?: string; contactStatus: string }[] }).items[0]!;
    assert(heard.heardAt, heard.contactStatus);
  } finally { globalThis.fetch = real; await desk.close(); }
});

test("web desk: admins add staff, others cannot, and a wrong password is refused", async () => {
  const store = new MemoryStore();
  await store.transaction(async tx => {
    for (const [uid, role] of [["demo-admin", "ADMIN"], ["demo-operator", "OPERATOR"]] as const) tx.put(orgPath("lira-demo") + "/members/" + uid, { uid, role, active: true });
  });
  const desk = await createDesk({ config, store, accounts, auth: { async verify(value) { const seat = seats.find(item => token(item) === value); if (!seat) throw new LiRAError(401, "UNAUTHENTICATED"); return "demo-" + seat; } } });
  await new Promise<void>(resolve => desk.server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + (desk.server.address() as AddressInfo).port;
  const send = (path: string, body?: object, seat?: Seat) => fetch(origin + path, { method: body ? "POST" : "GET",
    headers: { ...(seat ? { authorization: "Bearer " + token(seat) } : {}), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  try {
    assert.equal((await send("/desk/login", { email: "admin@example.org", password: "wrong" })).status, 401);
    assert.equal((await send("/desk/staff", undefined, "operator")).status, 403);
    assert.equal((await send("/desk/staff", { email: "x@example.org", role: "ADMIN" }, "operator")).status, 403);
    assert.equal((await send("/desk/staff", { email: "x@example.org", role: "PACK_PUBLISHER" }, "admin")).status, 400);
    assert.equal((await send("/desk/staff", { email: "New@Example.org", role: "REVIEWER" }, "admin")).status, 200);
    assert.equal((await send("/desk/staff", { email: "new@example.org", role: "ADMIN" }, "admin")).status, 409);
    assert(resets.includes("new@example.org"));
    const listed = await (await send("/desk/staff", undefined, "admin")).json() as { items: { email: string; role: string }[] };
    assert(listed.items.some(row => row.email === "new@example.org" && row.role === "REVIEWER"));
  } finally { await desk.close(); }
});

test("web desk with Twilio: signed key presses mark the heir heard, unsigned ones are refused", async () => {
  const store = new MemoryStore();
  await store.transaction(async tx => {
    tx.put(orgPath("lira-demo") + "/members/demo-operator", { uid: "demo-operator", role: "OPERATOR", active: true });
    tx.put(orgPath("lira-demo") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("lira-demo") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack(day(-1), day(365)));
  });
  const dialled: URLSearchParams[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    if (!String(input).startsWith("https://api.twilio.com/")) return realFetch(input, init);
    dialled.push(init!.body as URLSearchParams);
    return new Response(JSON.stringify({ sid: "CA-test" }), { status: 201 });
  }) as typeof fetch;
  const secret = "test-auth-token", publicUrl = "https://desk.example.test";
  const desk = await createDesk({ store, accounts, auth: { async verify() { return "demo-operator"; } },
    config: loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", LIRA_PUBLIC_URL: publicUrl,
      LIRA_TWILIO_ACCOUNT_SID: "AC" + "0".repeat(32), LIRA_TWILIO_AUTH_TOKEN: secret, LIRA_TWILIO_FROM: "+15005550006", LIRA_TWILIO_ALLOWED_NUMBERS: "9845000001" }) });
  await new Promise<void>(resolve => desk.server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + (desk.server.address() as AddressInfo).port;
  const call = async (path: string, body?: object, version?: number) => {
    const response = await realFetch(origin + path, { method: body ? "POST" : "GET", headers: { authorization: "Bearer " + token("operator"),
      ...(body ? { "content-type": "application/json", "idempotency-key": randomUUID() } : {}), ...(version ? { "if-match": '"v' + version + '"' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    assert(response.status < 300, path + " " + response.status);
    return await response.json() as never;
  };
  /** What Twilio would send: the form fields, signed over the public URL. */
  const twilio = async (url: string, fields: Record<string, string>, key = secret) => {
    const signature = createHmac("sha1", key).update(url + Object.keys(fields).sort().map(name => name + fields[name]).join("")).digest("base64");
    const response = await realFetch(origin + url.slice(publicUrl.length), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": signature }, body: new URLSearchParams(fields) });
    return { status: response.status, text: await response.text() };
  };
  try {
    const made = await call("/v1/orgs/lira-demo/cases", { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" }) as { id: string };
    const path = "/v1/orgs/lira-demo/cases/" + made.id;
    const version = async () => (await call(path + "/readiness") as { version: number }).version;
    await call(path + "/family/intake", { deceasedSex: "M", people: [{ token: "H1", kin: "CHILD", sex: "M", alive: "ALIVE", label: "child", minor: false, isApplicant: true, language: "kn", ownPhone: true, elderly: false }] }, await version());
    await call(path + "/family/answers", { religion: "HINDU" }, await version());
    const id = (await call(path + "/persons") as { items: { id: string }[] }).items[0]!.id;
    await call(path + "/persons/" + id + "/contacts", { kind: "MOBILE", value: "9845000001", source: "HEIR_SELF" }, await version());
    await call(path + "/rules/run", {}, await version());
    await call(path + "/outreach/start", {}, await version());
    assert.equal((await call("/desk/calls", {}) as { live: number }).live, 1);
    assert.equal(dialled[0]!.get("To"), "+919845000001");
    const voice = dialled[0]!.get("Url")!;
    assert.equal((await twilio(voice, { CallSid: "CA-test" }, "someone-else")).status, 401);
    let step = await twilio(voice, { CallSid: "CA-test" });
    assert.match(step.text, /<Gather/);
    const gather = voice.replace("/voice?", "/gather?");
    for (const digits of ["1", "2", "1"]) step = await twilio(gather, { Digits: digits });
    assert.match(step.text, /Someone is missing\. Nothing is wrong\./);
    for (const digits of ["1", "1"]) step = await twilio(gather, { Digits: digits });
    assert.match(step.text, /legal aid/);
    assert.equal((await twilio(dialled[0]!.get("StatusCallback")!, { CallStatus: "completed" })).status, 200);
    assert.deepEqual(await call("/desk/calls/sync", {}), { pending: [], finished: ["completed"] });
    assert((await call(path + "/persons") as { items: { heardAt?: string }[] }).items[0]!.heardAt);
  } finally { globalThis.fetch = realFetch; await desk.close(); }
});

test("call provider timeouts and server failures remain uncertain and are not reported as failed", async () => {
  const number = "+919845000001";
  const twilioSettings = { accountSid: "AC", authToken: "secret", from: "+15005550006", allowed: [number], publicUrl: "https://desk.example.test" };
  const bolnaSettings = { apiKey: "key", agentId: "agent", allowed: [number] };
  const timeout = (async () => { throw new Error("timeout after request was sent"); }) as typeof fetch;
  const serverError = (async () => new Response("{}", { status: 503 })) as typeof fetch;
  for (const provider of [timeout, serverError]) {
    for (const phone of [new TwilioTelephony("token", twilioSettings, provider), new BolnaTelephony("token", bolnaSettings, provider)]) {
      await phone.startCall({ attemptToken: "attempt-token", to: number, scriptVersion: "v1" });
      assert.equal(phone.live[0]!.status, "unknown");
      assert.equal(finishedCall.has(phone.live[0]!.status), false);
    }
  }
});

test("Twilio with Sarvam speaks the heir's language, and falls back if Sarvam fails", async () => {
  const settings = { accountSid: "AC", authToken: "secret", from: "+15005550006", allowed: ["+919845000001"], publicUrl: "https://desk.example.test", sarvamKey: "key" };
  const languages = new Set<string>();
  let working = true;
  const provider = (async (url: string | URL | Request, init?: RequestInit) => {
    if (!String(url).includes("sarvam")) return new Response(JSON.stringify({ sid: "CA-test" }), { status: 201 });
    if (!working) return new Response("{}", { status: 429 });
    languages.add((JSON.parse(String(init!.body)) as { language_code: string }).language_code);
    return new Response(JSON.stringify({ audios: [Buffer.from("RIFF").toString("base64")] }));
  }) as typeof fetch;
  const phone = new TwilioTelephony("token", settings, provider);
  await phone.startCall({ attemptToken: "a", to: "+919845000001", scriptVersion: "v", language: "ta" });
  assert.deepEqual([...languages], ["ta-IN"]);
  const readback = twiml("READBACK_CONFIRM", "https://desk.example.test/next", { missing: "2", wrong: "1" }, phone, "ta");
  assert.equal(readback.split("<Play>").length - 1, 8); // four clips, asked twice
  assert.doesNotMatch(readback, /<Say/);
  assert.equal(phone.recording(/audio\/([0-9a-f]+)\.wav/.exec(readback)![1]!)?.toString(), "RIFF");
  working = false;
  await phone.startCall({ attemptToken: "b", to: "+919845000001", scriptVersion: "v", language: "te" });
  assert.match(twiml("ITEM_ANYONE_MISSING", "https://desk.example.test/next", {}, phone, "te"), /<Say voice="Google.kn-IN/);
});

test("online with no phone provider, nothing answers for a heir", async () => {
  const store = new MemoryStore();
  const desk = await createDesk({ config: loadConfig(hostedEnv), store, accounts, auth: { async verify() { return "demo-operator"; } } });
  const port = await new Promise<number>(resolve => desk.server.listen(0, "127.0.0.1", () => resolve((desk.server.address() as { port: number }).port)));
  try {
    const answer = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      const request = httpRequest({ host: "127.0.0.1", port, path: "/desk/calls", method: "POST", headers: { host: loadConfig(hostedEnv).hosts[0]!, authorization: "Bearer x" } }, response => {
        let body = ""; response.on("data", chunk => body += chunk); response.on("end", () => resolve({ status: response.statusCode!, body }));
      });
      request.on("error", reject); request.end("{}");
    });
    assert.equal(answer.status, 403, answer.body);
    await store.transaction(async tx => tx.put(orgPath("lira-demo") + "/members/demo-operator", { uid: "demo-operator", role: "OPERATOR", active: true }));
    const approved = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      const request = httpRequest({ host: "127.0.0.1", port, path: "/desk/calls", method: "POST", headers: { host: loadConfig(hostedEnv).hosts[0]!, authorization: "Bearer x" } }, response => {
        let body = ""; response.on("data", chunk => body += chunk); response.on("end", () => resolve({ status: response.statusCode!, body }));
      });
      request.on("error", reject); request.end("{}");
    });
    assert.equal(approved.status, 422, approved.body);
    assert.match(approved.body, /NO_PHONE_PROVIDER/);
  } finally { await desk.close(); }
});

test("endings hang up, and every question waits for a key, including taking a yes back", () => {
  for (const end of ["CLOSE_RECEIPT_AND_LEGAL_AID", "LATER_GOODBYE", "NOT_CONFIRMED_GOODBYE", "OBJECTION_NOT_FILED"]) assert.doesNotMatch(twiml(end, "https://x.test/n"), /<Gather/, end);
  assert.match(twiml("STATUS_BACK", "https://x.test/n", { missing: "1", wrong: "1" }), /<Gather[\s\S]*press 3/);
  assert.match(twiml("CHECK_PRESS_5", "https://x.test/n"), /<Gather[\s\S]*press 5/);
});
