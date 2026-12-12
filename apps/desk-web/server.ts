/**
 * Staff web desk, demo only: serves the pages, forwards staff API calls to the real API in-process, and plays the fake phones.
 * Fictional data only. Local (emulator, loopback): npm run desk:web. Online (your Firebase project): see docs/DEPLOY.md.
 */
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { deleteApp } from "firebase-admin/app";
import { firebaseServices } from "../../packages/firebase/admin.js";
import type { Store, TokenAuth } from "../../packages/firebase/store.js";
import { LiRAError } from "../../packages/contracts/errors.js";
import { buildApp } from "../api/app.js";
import { loadConfig, loopbackHost, type Config } from "../api/config.js";
import { orgPath } from "../api/core.js";
import { MemoryTaskQueue } from "../api/adapters/tasks.js";
import { BolnaTelephony, callSteps, finishedCall } from "../api/adapters/telephony/bolna.js";
import { FakeTelephony } from "../api/adapters/telephony/fake.js";
import { MockPhone, type Persona } from "../mock-phone/index.js";
import { signIn } from "../desk-cli/client.js";
import { demoEmail, demoOrg, demoPassword, seed } from "../../fixtures/seed.js";

export const seats = ["operator", "reviewer", "central", "safety", "admin", "partner"] as const;
export type Seat = typeof seats[number];
const mime: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
/** The built staff app (frontend/dist in this repository). */
const site = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
/** How a fictional phone behaves, chosen by the last digit so the demo operator can pick the story. */
const personaFor = (number: string): Persona => number.endsWith("3") ? "NO_ANSWER" : number.endsWith("4") ? "SAYS_MISSING" : number.endsWith("5") ? "DISPUTES" : "CONFIRMS";

export interface DeskDeps { config: Config; store: Store; auth: TokenAuth; login: (seat: Seat) => Promise<string> }

const demoOnly = "The web desk is a demo: emulator or a fixture-only hosted project";
export async function createDesk({ config, store, auth, login }: DeskDeps) {
  if (config.mode !== "EMULATOR" && config.mode !== "HOSTED_FIXTURE") throw new Error(demoOnly);
  const hosted = config.mode === "HOSTED_FIXTURE";
  // The fake phones call the API in-process as localhost:80; browsers never reach the API except through the routes below.
  const inner = hosted ? { ...config, hosts: [...config.hosts, "localhost:80"] } : config;
  const bolna = config.bolna ? new BolnaTelephony(config.webhookToken, config.bolna) : undefined;
  const telephony = bolna ?? new FakeTelephony(config.webhookToken), tasks = new MemoryTaskQueue();
  // The demo clock starts at 10:30 IST today (inside the calling window) and only jumps forward.
  let skew = Date.parse(new Date().toISOString().slice(0, 10) + "T05:00:00.000Z") - Date.now();
  const clock = () => new Date(Date.now() + skew).toISOString();
  const app = await buildApp({ config: inner, store, auth, telephony, tasks, clock, rate: 2000 });
  const phone = new MockPhone(app, telephony, config.webhookToken, new Proxy({}, { get: (_target, number) => personaFor(String(number)) }));

  async function playCalls() {
    const before = { calls: telephony.calls.length, sms: telephony.sms.length };
    const end = Date.parse(clock()) + 3 * 86_400_000;
    for (let step = 0; step < 500; step++) {
      const next = tasks.pending().filter(task => Date.parse(task.at) <= end).sort((a, b) => a.at.localeCompare(b.at))[0];
      // Never jump the clock while a real phone is ringing, or the ladder would ring it again.
      if (!next || (bolna?.live.length && next.at > clock())) break;
      skew = Math.max(skew, Date.parse(next.at) - Date.now());
      for (const task of tasks.take(clock())) {
        await app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": config.webhookToken }, payload: task });
      }
      await phone.run();
    }
    // Counts only: numbers never leave the server.
    return { calls: telephony.calls.length - before.calls, sms: telephony.sms.length - before.sms, live: bolna?.live.length ?? 0 };
  }

  const hook = (path: string, payload: object) => app.inject({ method: "POST", url: "/v1/telephony/fake/" + path, headers: { "x-lira-webhook-token": config.webhookToken }, payload });
  let syncing = false;
  /** Reads each real call's result from Bolna and feeds it through the same script a keypad call uses. */
  async function syncCalls() {
    const finished: string[] = [];
    if (bolna && !syncing) {
      syncing = true;
      try {
        for (const call of [...bolna.live]) {
          let extracted: unknown;
          if (call.executionId) {
            const result = await bolna.execution(call.executionId).catch(() => undefined);
            if (!result?.status) continue;
            call.status = result.status;
            extracted = result.extracted_data;
          }
          if (!finishedCall.has(call.status)) continue;
          if (call.status === "completed") for (const step of callSteps(extracted)) await hook("gather", { attemptToken: call.attemptToken, ...step });
          await hook("status", { attemptToken: call.attemptToken, status: ["completed", "no-answer", "busy"].includes(call.status) ? call.status : "failed" });
          bolna.live.splice(bolna.live.indexOf(call), 1);
          finished.push(call.status);
        }
      } finally { syncing = false; }
    }
    // Last two digits only: full numbers never reach the browser.
    return { pending: (bolna?.live ?? []).map(call => ({ hint: "••" + call.to.slice(-2), status: call.status })), finished };
  }

  const reply = (response: ServerResponse, status: number, type: string, body: string | Buffer) => {
    response.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'" });
    response.end(body);
  };
  const json = (response: ServerResponse, status: number, value: unknown) => reply(response, status, "application/json", JSON.stringify(value));
  const body = async (request: IncomingMessage) => {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      size += (chunk as Buffer).length;
      if (size > 128 * 1024) throw new LiRAError(413, "SOURCE_TOO_LARGE");
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks);
  };

  async function handle(request: IncomingMessage, response: ServerResponse) {
    // Loopback names only, so a hostile web page cannot reach the desk through DNS rebinding or a cross-site post.
    const host = request.headers.host ?? "";
    const known = hosted ? config.hosts.includes(host) : /^(127\.0\.0\.1|localhost):\d{1,5}$/.test(host);
    if (!known || (request.headers.origin && request.headers.origin !== (hosted && !loopbackHost(host) ? "https://" : "http://") + host)) {
      return json(response, 403, { error: { code: "INVALID_INGRESS" } });
    }
    const url = new URL(request.url ?? "/", "http://desk.invalid");
    const method = request.method === "POST" ? "POST" : "GET";
    if (method === "GET" && !url.pathname.startsWith("/v1/")) {
      const path = resolve(site, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
      const type = mime[extname(path)];
      const file = type && path.startsWith(resolve(site) + sep) ? await readFile(path).catch(() => undefined) : undefined;
      return file ? reply(response, 200, type!, file) : json(response, 404, { error: { code: "NOT_FOUND" } });
    }
    if (method === "POST" && url.pathname === "/desk/login") {
      const seat = (JSON.parse((await body(request)).toString() || "{}") as { seat?: Seat }).seat;
      if (!seat || !seats.includes(seat)) return json(response, 400, { error: { code: "INVALID_REQUEST" } });
      return json(response, 200, { token: await login(seat), org: demoOrg, calling: bolna ? "live" : "simulated" });
    }
    if (method === "POST" && (url.pathname === "/desk/calls" || url.pathname === "/desk/calls/sync")) {
      await auth.verify((request.headers.authorization ?? "").replace(/^Bearer /, ""));
      return json(response, 200, url.pathname === "/desk/calls" ? await playCalls() : await syncCalls());
    }
    // Only staff and public routes: webhooks and internal task delivery are not reachable from the browser.
    if (!url.pathname.startsWith("/v1/orgs/") && !url.pathname.startsWith("/v1/public/")) return json(response, 404, { error: { code: "NOT_FOUND" } });
    const headers: Record<string, string> = { host: hosted ? config.hosts[0]! : "127.0.0.1" };
    for (const name of ["authorization", "content-type", "idempotency-key", "if-match"] as const) {
      const value = request.headers[name];
      if (typeof value === "string") headers[name] = value;
    }
    const result = await app.inject({ method, url: url.pathname + url.search, headers, ...(method === "POST" ? { payload: await body(request) } : {}) });
    reply(response, result.statusCode, String(result.headers["content-type"] ?? "application/json"), result.rawPayload);
  }

  const server = createServer((request, response) => {
    handle(request, response).catch(error => {
      if (response.headersSent) return response.end();
      json(response, error instanceof LiRAError ? error.status : 500, { error: { code: error instanceof LiRAError ? error.code : "INTERNAL_ERROR" } });
    });
  });
  return { server, close: async () => { server.closeAllConnections(); server.close(); await app.close(); } };
}

/** Password sign-in against the real Identity Toolkit, from the server only: the browser never sees the password or the key. */
async function cloudSignIn(key: string, email: string, password: string) {
  const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + encodeURIComponent(key), {
    method: "POST", headers: { "content-type": "application/json" }, redirect: "error", signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ email, password, returnSecureToken: true }) });
  if (!response.ok) throw new LiRAError(503, "AUTHORITY_UNAVAILABLE");
  return (await response.json() as { idToken: string }).idToken;
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("desk-web/server.ts")) {
  const config = loadConfig();
  const hosted = config.mode === "HOSTED_FIXTURE";
  if (!hosted && config.mode !== "EMULATOR") throw new Error(demoOnly);
  const key = process.env.LIRA_FIREBASE_WEB_API_KEY ?? "", password = hosted ? process.env.LIRA_DEMO_PASSWORD ?? "" : demoPassword;
  if (hosted && (!key || password.length < 16 || password === demoPassword)) throw new Error("Set LIRA_FIREBASE_WEB_API_KEY and your own LIRA_DEMO_PASSWORD (16 characters or more)");
  const firebase = firebaseServices(config.projectId, !hosted);
  // The emulator is seeded by `npm run desk:web`; an online project is seeded here. Seeding never overwrites a case.
  if (hosted) await seed(firebase.store, firebase.auth, new Date().toISOString(), password, false);
  // Three seats the v1 seed does not create.
  for (const [seat, role] of [["central", "CENTRAL_REVIEWER"], ["safety", "SAFETY_LEAD"], ["partner", "DLSA_PARTNER"]] as const) {
    const uid = "demo-" + seat, user = { email: uid + "@lira.invalid", emailVerified: true, password };
    await firebase.auth.createUser({ uid, ...user }).catch(() => firebase.auth.updateUser(uid, user));
    await firebase.store.transaction(async tx => { tx.put(orgPath(demoOrg) + "/members/" + uid, { uid, role, active: true }); });
  }
  const email = (seat: Seat) => seat === "central" || seat === "safety" || seat === "partner" ? "demo-" + seat + "@lira.invalid" : demoEmail(seat);
  const desk = await createDesk({ config, store: firebase.store, auth: firebase.tokenAuth,
    login: seat => hosted ? cloudSignIn(key, email(seat), password) : signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST!, email(seat), password) });
  const port = Number(process.env.PORT ?? process.env.LIRA_DESK_WEB_PORT ?? "4310");
  // Open to the network only when a public host name is allowed.
  const online = hosted && !config.hosts.every(loopbackHost);
  desk.server.listen(port, online ? "0.0.0.0" : "127.0.0.1", () => console.log("\nLiRA staff desk (fictional data only)" + (online ? " on port " + port : ": http://127.0.0.1:" + port) + "\nPress Ctrl+C to stop."));
  const stop = () => { void desk.close().then(() => deleteApp(firebase.app)); };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
