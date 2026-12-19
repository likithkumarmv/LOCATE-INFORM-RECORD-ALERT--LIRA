import type { FamilyCounts } from "../api/adapters/telephony/callScript.js";
import { timingSafeEqual } from "node:crypto";
/**
 * Staff web desk, demo only: serves the pages, forwards staff API calls to the real API in-process, and plays the fake phones.
 * Fictional data only. Local (emulator, loopback): npm run desk:web. Online (your Firebase project): see docs/DEPLOY.md.
 */
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { networkInterfaces } from "node:os";
import { parseEnv } from "node:util";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { deleteApp } from "firebase-admin/app";
import { firebaseServices } from "../../packages/firebase/admin.js";
import type { Store, TokenAuth } from "../../packages/firebase/store.js";
import { LiRAError } from "../../packages/contracts/errors.js";
import { buildApp } from "../api/app.js";
import { loadConfig, loopbackHost, type Config } from "../api/config.js";
import { orgPath } from "../api/core.js";
import { casePath } from "../api/core.js";
import { StoreTaskQueue } from "../api/adapters/tasks.js";
import { RazorpayPayments } from "../api/adapters/payments.js";
import { BolnaTelephony, callSteps, finishedCall } from "../api/adapters/telephony/bolna.js";
import { FakeTelephony } from "../api/adapters/telephony/fake.js";
import { TwilioTelephony, twiml } from "../api/adapters/telephony/twilio.js";
import { automaticProcessor } from "./automatic.js";
import { trialInterviewAllowed } from "./trialInterview.js";
import { MockPhone, type Persona } from "../mock-phone/index.js";
import { callerIp, createGuard, puzzled } from "./guard.js";
import { demoOrg, demoPassword, seed } from "../../fixtures/seed.js";
import { firebaseAccounts, type Accounts } from "./accounts.js";

export const staffRoles = ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD", "ADMIN", "DLSA_PARTNER"] as const;
type StaffRole = typeof staffRoles[number];
const address = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const mime: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".css": "text/css", ".ttf": "font/ttf", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".pdf": "application/pdf", ".mp3": "audio/mpeg" };
/** The built staff app (frontend/dist in this repository). */
const site = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
/** How a fictional phone behaves, chosen by the last digit so the demo operator can pick the story. */
const personaFor = (number: string): Persona => number.endsWith("3") ? "NO_ANSWER" : number.endsWith("4") ? "SAYS_MISSING" : number.endsWith("5") ? "DISPUTES" : "CONFIRMS";

export interface DeskDeps { config: Config; store: Store; auth: TokenAuth; accounts: Accounts }

/** Creates (or re-roles) a staff member and emails them a link to choose their password. */
export async function addStaff(store: Store, accounts: Accounts, email: string, role: StaffRole, by: string) {
  const known = await accounts.uidFor(email);
  if (known && await store.get(orgPath(demoOrg) + "/members/" + known)) throw new LiRAError(409, "STAFF_EXISTS");
  const uid = await accounts.claim(email), at = new Date().toISOString();
  await store.transaction(async tx => {
    tx.put(orgPath(demoOrg) + "/members/" + uid, { uid, role, active: true });
    tx.put(orgPath(demoOrg) + "/audit/staff-" + uid, { id: "staff-" + uid, kind: "STAFF_ADDED", actor: by, occurredAt: at, target: uid });
  });
  await accounts.sendReset(email);
  return uid;
}

const demoOnly = "The web desk is a demo: emulator or a fixture-only hosted project";
export async function createDesk({ config, store, auth, accounts }: DeskDeps) {
  if (config.mode !== "EMULATOR" && config.mode !== "HOSTED_FIXTURE") throw new Error(demoOnly);
  const hosted = config.mode === "HOSTED_FIXTURE";
  // The fake phones call the API in-process as localhost:80; browsers never reach the API except through the routes below.
  const inner = hosted ? { ...config, hosts: [...config.hosts, "localhost:80"] } : config;
  const bolna = config.bolna ? new BolnaTelephony(config.webhookToken, config.bolna) : undefined;
  const twilio = config.twilio ? new TwilioTelephony(config.webhookToken, config.twilio, fetch,
    hosted ? async (attemptToken, callSid) => {
      await store.transaction(async tx => tx.put("trialInterviewAuthorizations/" + attemptToken,
        { callSid, synthetic: true, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() }));
    } : undefined) : undefined;
  const real = twilio ?? bolna;
  const telephony = real ?? new FakeTelephony(config.webhookToken), tasks = new StoreTaskQueue(store);
  // The demo clock starts at 10:30 IST today (inside the calling window) and only jumps forward.
  // Online with a real phone line the clock is the real one, so nobody is rung at night.
  const live = Boolean(real) && hosted;
  let skew = live ? 0 : Date.parse(new Date().toISOString().slice(0, 10) + "T05:00:00.000Z") - Date.now();
  const clock = () => new Date(Date.now() + skew).toISOString();
  const payments = config.razorpayTest ? new RazorpayPayments(config.razorpayTest.keyId, config.razorpayTest.keySecret, fetch, true) : undefined;
  const app = await buildApp({ config: inner, store, auth, telephony, tasks, clock, rate: 2000, ...(payments ? { payments } : {}) });
  const phone = new MockPhone(app, telephony, config.webhookToken, new Proxy({}, { get: (_target, number) => personaFor(String(number)) }));

  /** Runs what is due now; a step that fails is put back for the next tick. */
  async function runDue(scope?: { org: string; caseId: string }) {
    // Queuing calls nobody can place would use up a heir's two calls; leave the steps waiting instead.
    if (!canCall) return 0;
    let ran = 0;
    for (const task of await tasks.take(clock(), scope)) {
      try {
        const done = await app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": config.webhookToken }, payload: task });
        await tasks.finish(task, done.statusCode < 300);
        if (done.statusCode < 300) ran++;
      } catch (error) {
        await tasks.finish(task, false);
        throw error;
      }
    }
    return ran;
  }
  const practice = config.mode === "EMULATOR", canCall = practice || Boolean(real);
  async function playCalls() {
    if (!canCall) throw new LiRAError(422, "NO_PHONE_PROVIDER");
    const before = { calls: telephony.calls.length, sms: telephony.sms.length };
    const end = Date.parse(clock()) + 3 * 86_400_000;
    for (let step = 0; step < 500; step++) {
      const next = (await tasks.pending()).filter(task => Date.parse(task.at) <= end).sort((a, b) => a.at.localeCompare(b.at))[0];
      // Never jump the clock while a real phone is ringing, or the ladder would ring it again.
      if (!next || ((live || real?.live.length) && next.at > clock())) break;
      skew = Math.max(skew, Date.parse(next.at) - Date.now());
      await runDue();
      if (practice) await phone.run();
    }
    // Counts only: numbers never leave the server.
    return { calls: telephony.calls.length - before.calls, sms: telephony.sms.length - before.sms, live: real?.live.length ?? 0 };
  }

  const hook = (path: string, payload: object) => app.inject({ method: "POST", url: "/v1/telephony/fake/" + path, headers: { "x-lira-webhook-token": config.webhookToken }, payload });
  const smsHook = (payload: object) => app.inject({ method: "POST", url: "/v1/sms/fake/status", headers: { "x-lira-webhook-token": config.webhookToken }, payload });
  let syncing = false;
  /** Ends calls that are over. Bolna is asked for its result here; Twilio has already sent each key press. */
  async function syncCalls() {
    const finished: string[] = [];
    if (real && !syncing) {
      syncing = true;
      try {
        for (const call of [...real.live]) {
          let extracted: unknown;
          if (bolna && !twilio && call.executionId) {
            const result = await bolna.execution(call.executionId).catch(() => undefined);
            if (!result?.status) continue;
            call.status = result.status;
            extracted = result.extracted_data;
          }
          if (!finishedCall.has(call.status)) continue;
          if (bolna && !twilio && call.status === "completed") for (const step of callSteps(extracted)) await hook("gather", { attemptToken: call.attemptToken, ...step });
          if (!("reported" in call && call.reported)) await ended(call.attemptToken, call.status);
          real.live.splice(real.live.indexOf(call as never), 1);
          finished.push(call.status);
        }
      } finally { syncing = false; }
    }
    // Last two digits only: full numbers never reach the browser.
    return { pending: (real?.live ?? []).map(call => ({ hint: "••" + call.to.slice(-2), status: call.status })), finished };
  }
  const ended = (attemptToken: string, status: string) => hook("status", { attemptToken, status: ["completed", "no-answer", "busy"].includes(status) ? status : "failed" });

  /** Twilio's callbacks. The signature, made with the account's auth token, is what lets them in. */
  async function twilioHook(phone: TwilioTelephony, step: string, request: IncomingMessage, response: ServerResponse) {
    const form = new URLSearchParams((await body(request)).toString());
    const attemptToken = new URL(request.url!, "http://desk.invalid").searchParams.get("call") ?? "";
    const signature = String(request.headers["x-twilio-signature"] ?? "");
    if (!phone.signed(request.url!, form, signature)) {
      // Observed trial voice fetches omit signatures. Only an explicitly enrolled synthetic test may use a
      // short-lived capability bound to the call SID returned by authenticated Twilio call creation.
      const test = !signature && config.mode === "HOSTED_FIXTURE" && ["voice", "gather"].includes(step) && /^[A-Za-z0-9_-]{32,128}$/.test(attemptToken)
        ? await store.get<{ callSid: string; expiresAt: string; synthetic: boolean }>("trialInterviewAuthorizations/" + attemptToken) : undefined;
      if (!trialInterviewAllowed({ signature, mode: config.mode, step, token: attemptToken, test, now: new Date().toISOString(),
        callSid: form.get("CallSid") ?? "", accountSid: form.get("AccountSid") ?? "", expectedAccountSid: config.twilio?.accountSid,
        allowed: config.twilio?.allowed ?? [], to: form.get("To") ?? "" })) {
        throw new LiRAError(401, "WEBHOOK_UNVERIFIED");
      }
    }
    const call = phone.live.find(item => item.attemptToken === attemptToken);
    if (step === "status") {
      const status = form.get("CallStatus") ?? "failed";
      if (!finishedCall.has(status)) return json(response, 200, { ok: true });
      if (call) { call.status = status; call.reported = true; }
      await ended(attemptToken, status);
      return json(response, 200, { ok: true });
    }
    const digits = step === "gather" ? form.get("Digits") ?? "" : undefined;
    if (call) {
      call.status = "in-progress";
      if (call.prompt === "ITEM_ANYONE_MISSING") call.answers.missing = digits;
      if (call.prompt === "ITEM_ANYONE_WRONG") call.answers.wrong = digits;
    }
    const result = await hook("gather", { attemptToken, ...(digits === undefined ? {} : { digits }) });
    if (result.statusCode >= 300) throw new LiRAError(404, "NOT_FOUND");
    const { prompt, answers, family } = result.json() as { prompt: string; answers?: { missing: string; wrong: string }; family?: FamilyCounts };
    if (call && family) call.family = family;
    if (call && answers) call.answers = answers;
    if (call) call.prompt = prompt;
    const action = config.twilio!.publicUrl + "/desk/twilio/gather?call=" + encodeURIComponent(attemptToken);
    return reply(response, 200, "text/xml; charset=utf-8", twiml(prompt, action, call?.answers, phone, call?.language, call?.family));
  }

  /** Twilio delivery receipts are signed; interim states do not close a message that may still be delivered. */
  async function twilioSmsHook(phone: TwilioTelephony, request: IncomingMessage, response: ServerResponse) {
    const form = new URLSearchParams((await body(request)).toString());
    if (!phone.signed(request.url!, form, String(request.headers["x-twilio-signature"] ?? ""))) throw new LiRAError(401, "WEBHOOK_UNVERIFIED");
    const attemptToken = new URL(request.url!, "http://desk.invalid").searchParams.get("attempt") ?? "";
    const providerStatus = form.get("MessageStatus") ?? "";
    if (providerStatus === "delivered" || providerStatus === "undelivered" || providerStatus === "failed") {
      const result = await smsHook({ attemptToken, status: providerStatus === "delivered" ? "delivered" : "undelivered" });
      if (result.statusCode >= 300) throw new LiRAError(404, "NOT_FOUND");
    }
    return json(response, 200, { ok: true });
  }

  const guard = createGuard();
  const reply = (response: ServerResponse, status: number, type: string, body: string | Buffer, voiceWorker = false) => {
    response.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff",
      "x-frame-options": "DENY", "referrer-policy": "no-referrer", "cross-origin-opener-policy": "same-origin", "cross-origin-resource-policy": "same-origin",
      "permissions-policy": "camera=(), microphone=(self), on-device-speech-recognition=(self), payment=(), geolocation=(self)", ...(hosted ? { "strict-transport-security": "max-age=31536000; includeSubDomains" } : {}),
      "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        + (voiceWorker ? "; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' https://huggingface.co https://*.cdn.hf.co https://*.huggingface.co" : "") });
    response.end(body);
  };
  const json = (response: ServerResponse, status: number, value: unknown) => reply(response, status, "application/json", JSON.stringify(value));
  const body = async (request: IncomingMessage) => {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      size += (chunk as Buffer).length;
      // Record images for reading are the one large body.
      if (size > 3 * 1024 * 1024) throw new LiRAError(413, "SOURCE_TOO_LARGE");
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks);
  };

  const parsed = async (request: IncomingMessage) => {
    try { return JSON.parse((await body(request)).toString() || "{}") as Record<string, unknown>; }
    catch { throw new LiRAError(400, "INVALID_REQUEST"); }
  };
  const emailFrom = (value: unknown) => {
    const email = String(value ?? "").trim().toLowerCase();
    if (!address.test(email)) throw new LiRAError(400, "INVALID_REQUEST");
    return email;
  };
  /** The staff screen: only an active admin of this organisation. */
  async function admin(request: IncomingMessage) {
    const uid = await auth.verify((request.headers.authorization ?? "").replace(/^Bearer /, ""));
    const member = await store.get<{ role: string; active: boolean }>(orgPath(demoOrg) + "/members/" + uid);
    if (!member?.active || member.role !== "ADMIN") throw new LiRAError(403, "FORBIDDEN");
    return uid;
  }

  /** A signature alone is not enough to place calls: a removed or read-only member holds a valid one too. */
  async function caller(request: IncomingMessage) {
    const uid = await auth.verify((request.headers.authorization ?? "").replace(/^Bearer /, ""));
    const member = await store.get<{ role: string; active: boolean }>(orgPath(demoOrg) + "/members/" + uid);
    if (!member?.active || !["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"].includes(member.role)) throw new LiRAError(403, "FORBIDDEN");
    return { uid, role: member.role };
  }

  // An explicit operator click may bring forward one already queued synthetic demo job.
  // The ladder still enforces the IST window, cooldown and pre-consent call cap.
  async function fastTrackDemo(caseId: unknown, actor: { uid: string; role: string }) {
    if (!hosted || process.env.LIRA_DEMO_FAST_CALLS !== "true") return;
    if (actor.role !== "OPERATOR" || typeof caseId !== "string" || !/^[0-9a-f-]{36}$/i.test(caseId)) throw new LiRAError(403, "FORBIDDEN");
    const record = await store.get<{ assigned: string[] }>(casePath(demoOrg, caseId));
    if (!record?.assigned.includes(actor.uid)) throw new LiRAError(403, "FORBIDDEN");
    const now = clock();
    for (const job of await tasks.pending()) {
      if (job.kind === "LADDER" && job.caseId === caseId && job.at > now) await tasks.enqueue({ ...job, at: now });
    }
  }

  /** The page a phone opens from a test QR. Plain HTML, no script, no personal data, and it says TEST everywhere. */
  async function payPage(request: IncomingMessage, response: ServerResponse) {
    const token = /^\/pay\/([0-9a-f]{32})$/.exec(request.url ?? "")?.[1];
    if (!token) return json(response, 404, { error: { code: "NOT_FOUND" } });
    const outcome = request.method === "POST" ? new URLSearchParams((await body(request)).toString()).get("outcome") : null;
    const result = await app.inject({ method: outcome ? "POST" : "GET", url: "/v1/public/test-pay/" + token, headers: { host: hosted ? config.hosts[0]! : "127.0.0.1" }, ...(outcome ? { payload: { outcome } } : {}) });
    if (result.statusCode >= 300) return json(response, 404, { error: { code: "NOT_FOUND" } });
    const { amountInr, status } = result.json() as { amountInr: number; status: string };
    const state = status === "TEST_PAID" ? "<h2 class=ok>✓ Test payment successful</h2><p>Reference TEST-" + token.slice(0, 12).toUpperCase() + "</p>"
      : status === "TEST_FAILED" ? "<h2 class=bad>✕ Test payment failed</h2>"
      : "<form method=post><button name=outcome value=SUCCESS>Pay (test success)</button><button class=alt name=outcome value=FAILURE>Fail (test)</button></form>";
    return reply(response, 200, "text/html; charset=utf-8", "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>LiRA test payment</title>"
      + "<style>body{font-family:system-ui;background:#f4efe3;color:#1d2b22;margin:0;padding:24px;text-align:center}.band{background:#b3461f;color:#fff;padding:12px;border-radius:10px;font-weight:700}"
      + "h1{font-size:3rem;margin:24px}button{display:block;width:100%;max-width:340px;margin:12px auto;padding:16px;font-size:1.1rem;border:0;border-radius:12px;background:#1f5f7a;color:#fff}.alt{background:#8a7a5c}.ok{color:#14606e}.bad{color:#b3461f}</style>"
      + "<div class=band>TEST MODE — NO MONEY MOVES</div><p>LiRA Land Desk</p><h1>₹" + Number(amountInr) + "</h1>" + state + "<p>ಇದು ಪರೀಕ್ಷಾ ಪಾವತಿ. ಹಣ ವರ್ಗಾವಣೆ ಆಗುವುದಿಲ್ಲ.</p>");
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const host = request.headers.host ?? "";
    const known = hosted ? config.hosts.includes(host) : /^(127\.0\.0\.1|localhost):\d{1,5}$/.test(host);
    if (!known) return json(response, 403, { error: { code: "INVALID_INGRESS" } });
    if (hosted && request.headers["x-forwarded-proto"] === "http") {
      response.writeHead(308, { location: "https://" + host + (request.url ?? "/") });
      return response.end();
    }
    if (request.url?.startsWith("/pay/")) { guard.limit("pay:all", 300); return payPage(request, response); }
    // Before the browser checks: Twilio is not a browser, and every one of these requests must be signed.
    const callback = /^\/desk\/twilio\/(voice|gather|status)\?/.exec(request.url ?? "");
    if (twilio && callback && request.method === "POST") return twilioHook(twilio, callback[1]!, request, response);
    if (twilio && /^\/desk\/twilio\/sms\?/.test(request.url ?? "") && request.method === "POST") return twilioSmsHook(twilio, request, response);
    if (twilio && request.url === "/desk/twilio/inbound" && request.method === "POST") {
      const form = new URLSearchParams((await body(request)).toString());
      if (!twilio.signed(request.url, form, String(request.headers["x-twilio-signature"] ?? ""))) throw new LiRAError(401, "WEBHOOK_UNVERIFIED");
      // A missed call costs the caller nothing: refuse it and ring them back.
      await hook("inbound", { from: form.get("From") ?? "", org: demoOrg, kind: "MISSED_CALL" });
      return reply(response, 200, "text/xml; charset=utf-8", "<Response><Reject/></Response>");
    }
    // Twilio fetches the recordings without signing; they hold only the fixed script.
    const clip = twilio?.recording(/^\/desk\/twilio\/audio\/([0-9a-f]{32})\.wav$/.exec(request.url ?? "")?.[1] ?? "");
    if (clip && request.method === "GET") return reply(response, 200, "audio/wav", clip);
    // Loopback names only, so a hostile web page cannot reach the desk through DNS rebinding or a cross-site post.
    if (request.headers.origin && request.headers.origin !== (hosted && !loopbackHost(host) ? "https://" : "http://") + host) {
      return json(response, 403, { error: { code: "INVALID_INGRESS" } });
    }
    const url = new URL(request.url ?? "/", "http://desk.invalid");
    if (request.method === "GET" && (url.pathname === "/v1/health/live" || url.pathname === "/api/health")) return json(response, 200, { status: "ok", mode: config.mode, timestamp: new Date().toISOString() });
    const ip = callerIp(request, hosted);
    if (request.method === "GET" && url.pathname === "/desk/challenge") { guard.limit("puzzle:" + ip, 60); return json(response, 200, guard.puzzle()); }
    // The router decodes %6C and friends, so the guards must look at the same path the router will.
    let asked = url.pathname;
    try { asked = decodeURIComponent(asked); } catch { /* a broken escape reaches no route */ }
    if (request.method === "GET" && asked.startsWith("/v1/public/")) { guard.limit("get:" + ip, 120); guard.limit("public:get:all", 6000); }
    if (request.method === "POST") {
      if (url.pathname === "/desk/login") { guard.limit("login:" + ip, 10); guard.limit("login:all", 300); }
      if (url.pathname === "/desk/reset") { guard.limit("reset:" + ip, 3); guard.limit("reset:all", 30, 60); }
      if (asked.startsWith("/v1/public/")) { guard.limit("post:" + ip, 30); guard.limit("public:post:all", 1200); }
      if (puzzled.includes(asked)) guard.proof(request.headers["x-lira-proof"]);
    }
    const method = request.method === "POST" || request.method === "PATCH" ? request.method : "GET";
    if (method === "GET" && !url.pathname.startsWith("/v1/") && !url.pathname.startsWith("/desk/")) {
      const path = resolve(site, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
      const type = mime[extname(path)];
      const file = type && path.startsWith(resolve(site) + sep) ? await readFile(path).catch(() => undefined) : undefined;
      const voiceWorker = /^\/assets\/private-voice-worker-[\w-]+\.js$/.test(url.pathname);
      return file ? reply(response, 200, type!, file, voiceWorker) : json(response, 404, { error: { code: "NOT_FOUND" } });
    }
    if (method === "POST" && url.pathname === "/desk/login") {
      const given = await parsed(request);
      const password = String(given.password ?? "");
      if (!password || password.length > 200) throw new LiRAError(401, "SIGN_IN_FAILED");
      return json(response, 200, { token: await accounts.signIn(emailFrom(given.email), password), org: demoOrg, calling: real ? "live" : "simulated", practice: config.mode === "EMULATOR" });
    }
    if (method === "POST" && url.pathname === "/desk/reset") {
      // The same answer whether or not the address has an account.
      await accounts.sendReset(emailFrom((await parsed(request)).email));
      return json(response, 200, { ok: true });
    }
    if (url.pathname === "/desk/staff" && method === "GET") {
      await admin(request);
      const members = await store.list<{ uid: string; role: string; active: boolean }>(orgPath(demoOrg) + "/members", { limit: 100 });
      return json(response, 200, { items: await Promise.all(members.filter(row => (staffRoles as readonly string[]).includes(row.role))
        .map(async row => ({ uid: row.uid, role: row.role, active: row.active, email: await accounts.email(row.uid) }))) });
    }
    if (url.pathname === "/desk/staff" && method === "POST") {
      const by = await admin(request);
      const given = await parsed(request);
      if (!(staffRoles as readonly string[]).includes(String(given.role))) throw new LiRAError(400, "INVALID_REQUEST");
      return json(response, 200, { uid: await addStaff(store, accounts, emailFrom(given.email), given.role as StaffRole, by) });
    }
    if (method === "POST" && (url.pathname === "/desk/calls" || url.pathname === "/desk/calls/sync")) {
      const actor = await caller(request);
      if (url.pathname === "/desk/calls" && hosted && process.env.LIRA_DEMO_FAST_CALLS === "true") {
        await fastTrackDemo((await parsed(request)).caseId, actor);
      }
      return json(response, 200, url.pathname === "/desk/calls" ? await playCalls() : await syncCalls());
    }
    if (["/v1/internal/cron/tick", "/v1/internal/cron/billing"].includes(url.pathname) && request.method === "POST") {
      const given = Buffer.from(String(request.headers["x-cron-secret"] ?? "")), expected = Buffer.from(config.cronSecret ?? "");
      if (!expected.length || given.length !== expected.length || !timingSafeEqual(given, expected)) throw new LiRAError(401, "WEBHOOK_UNVERIFIED");
      if (url.pathname.endsWith("/tick")) await syncCalls();
      const billing = await app.inject({ method: "POST", url: "/v1/internal/jobs/institutional-billing",
        headers: { host: hosted ? config.hosts[0]! : "127.0.0.1", "x-lira-webhook-token": config.webhookToken },
        payload: { org: demoOrg } });
      if (billing.statusCode !== 200) throw new LiRAError(503, "BILLING_JOB_FAILED");
      return json(response, 200, { ran: url.pathname.endsWith("/tick") ? await runDue() : 0, billing: billing.json() });
    }
    if (url.pathname === "/v1/payments/razorpay/webhook" && method === "POST") {
      const result = await app.inject({ method, url: url.pathname, headers: {
        host: hosted ? config.hosts[0]! : "127.0.0.1", "content-type": String(request.headers["content-type"] ?? ""),
        "x-razorpay-signature": String(request.headers["x-razorpay-signature"] ?? ""),
      }, payload: await body(request) });
      return reply(response, result.statusCode, String(result.headers["content-type"] ?? "application/json"), result.rawPayload);
    }
    // Lyzr calls back with its own secret, checked by the API.
    const lyzrHook = /^\/v1\/webhooks\/lyzr\/superflow-(resolved|fraud-hold)$/.test(url.pathname) && request.method === "POST";
    // Only staff and public routes: webhooks and internal task delivery are not reachable from the browser.
    if (!lyzrHook && !url.pathname.startsWith("/v1/orgs/") && !url.pathname.startsWith("/v1/public/")) return json(response, 404, { error: { code: "NOT_FOUND" } });
    const headers: Record<string, string> = { host: hosted ? config.hosts[0]! : "127.0.0.1" };
    for (const name of ["authorization", "content-type", "idempotency-key", "if-match", "x-lyzr-callback-secret"] as const) {
      const value = request.headers[name];
      if (typeof value === "string") headers[name] = value;
    }
    const result = await app.inject({ method, url: url.pathname + url.search, headers, ...(hosted ? { remoteAddress: ip } : {}), ...(method !== "GET" ? { payload: await body(request) } : {}) });
    reply(response, result.statusCode, String(result.headers["content-type"] ?? "application/json"), result.rawPayload);
    if (method === "POST" && config.fastDemoCalls && twilio && result.statusCode === 200) {
      const match = /^\/v1\/orgs\/([^/]+)\/cases\/([^/]+)\/outreach\/start$/.exec(url.pathname);
      // The successful API response has already verified assignment and Operator permissions.
      if (match && Number(result.json().count) > 0) {
        const scope = { org: match[1]!, caseId: match[2]! };
        void runDue(scope).catch(() => {
          console.error("Immediate demo call processing needs retry; queued work is retained");
        });
      }
    }
  }

  const server = createServer((request, response) => {
    handle(request, response).catch(error => {
      if (response.headersSent) return response.end();
      json(response, error instanceof LiRAError ? error.status : 500, { error: { code: error instanceof LiRAError ? error.code : "INTERNAL_ERROR" } });
    });
  });
  // For a phone on the same Wi-Fi: a second listener that can serve the test page and nothing else.
  const payServer = createServer((request, response) => {
    payPage(request, response).catch(() => { if (!response.headersSent) json(response, 500, { error: { code: "INTERNAL_ERROR" } }); });
  });
  // Hosted live providers process due work without a browser or a button. The durable queue owns task leases.
  const processor = hosted && real ? automaticProcessor(async () => { await syncCalls(); await runDue(); },
    () => console.error("Automatic contact processing needs retry; queued work is retained")) : undefined;
  if (processor) server.once("listening", () => { void processor.tick(); });
  return { server, payServer, close: async () => { processor?.stop(); server.closeAllConnections(); server.close(); payServer.closeAllConnections(); payServer.close(); await app.close(); } };
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("desk-web/server.ts")) {
  const environment = { ...process.env };
  if (environment.RENDER === "true" && environment.LIRA_MODE === "HOSTED_FIXTURE") {
    const secret = await readFile("/etc/secrets/lira-lyzr.env", "utf8").catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return "";
    });
    for (const [key, value] of Object.entries(parseEnv(secret))) {
      if (key === "LIRA_AI_SYNTHETIC_LIVE" || /^LIRA_LYZR_(API_KEY|AGENT_[A-Z_]+)$/.test(key)) environment[key] = value;
    }
  }
  const config = loadConfig(environment);
  const hosted = config.mode === "HOSTED_FIXTURE";
  if (!hosted && config.mode !== "EMULATOR") throw new Error(demoOnly);
  const key = process.env.LIRA_FIREBASE_WEB_API_KEY ?? "", firstAdmin = (process.env.LIRA_ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (hosted && (!key || !address.test(firstAdmin))) throw new Error("Set LIRA_FIREBASE_WEB_API_KEY and LIRA_ADMIN_EMAIL");
  const firebase = firebaseServices(config.projectId, !hosted);
  const accounts = firebaseAccounts(firebase.auth, key, hosted ? undefined : process.env.FIREBASE_AUTH_EMULATOR_HOST);
  if (hosted) {
    // Policy packs only: an online project has no shared accounts and no sample cases. The first admin adds everyone else.
    await seed(firebase.store, firebase.auth, new Date().toISOString(), null, false);
    await addStaff(firebase.store, accounts, firstAdmin, "ADMIN", "setup").catch(error => {
      if (!(error instanceof LiRAError && error.code === "STAFF_EXISTS")) throw error;
    });
  } else {
    // Three local accounts the v1 seed does not create; `npm run desk:web` seeds the rest first.
    for (const [seat, role] of [["central", "CENTRAL_REVIEWER"], ["safety", "SAFETY_LEAD"], ["partner", "DLSA_PARTNER"]] as const) {
      const uid = "demo-" + seat, user = { email: uid + "@lira.invalid", emailVerified: true, password: demoPassword };
      await firebase.auth.createUser({ uid, ...user }).catch(() => firebase.auth.updateUser(uid, user));
      await firebase.store.transaction(async tx => { tx.put(orgPath(demoOrg) + "/members/" + uid, { uid, role, active: true }); });
    }
  }
  const port = Number(process.env.PORT ?? process.env.LIRA_DESK_WEB_PORT ?? "4310");
  // Open to the network only when a public host name is allowed.
  const online = hosted && !config.hosts.every(loopbackHost);
  const lan = online ? undefined : Object.entries(networkInterfaces()).filter(([name]) => !/vEthernet|WSL|Virtual|VMware|Docker/i.test(name)).flatMap(([, list]) => list ?? []).find(item => item.family === "IPv4" && !item.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address))?.address;
  if (lan && !online) config.testPayBase = "http://" + lan + ":" + (port + 1);
  const desk = await createDesk({ config, store: firebase.store, auth: firebase.tokenAuth, accounts });
  if (lan && !online) desk.payServer.listen(port + 1, lan);
  desk.server.listen(port, online ? "0.0.0.0" : "127.0.0.1", () => console.log("\nLiRA staff desk on " + (online ? "port " + port : "http://127.0.0.1:" + port) + "\nPress Ctrl+C to stop."));
  const stop = () => { void desk.close().then(() => deleteApp(firebase.app)); };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
