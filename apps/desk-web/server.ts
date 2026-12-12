/**
 * Staff web desk, demo only: serves the pages, forwards staff API calls to the real API in-process, and plays the fake phones.
 * It binds to loopback and refuses anything but the emulator. Run: npm run desk:web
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
import { loadConfig, type Config } from "../api/config.js";
import { orgPath } from "../api/core.js";
import { MemoryTaskQueue } from "../api/adapters/tasks.js";
import { FakeTelephony } from "../api/adapters/telephony/fake.js";
import { MockPhone, type Persona } from "../mock-phone/index.js";
import { signIn } from "../desk-cli/client.js";
import { demoEmail, demoOrg, demoPassword } from "../../fixtures/seed.js";

export const seats = ["operator", "reviewer", "central", "safety", "admin", "partner"] as const;
export type Seat = typeof seats[number];
const mime: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf", ".svg": "image/svg+xml" };
/** The built staff app (frontend/dist in this repository). */
const site = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
/** How a fictional phone behaves, chosen by the last digit so the demo operator can pick the story. */
const personaFor = (number: string): Persona => number.endsWith("3") ? "NO_ANSWER" : number.endsWith("4") ? "SAYS_MISSING" : number.endsWith("5") ? "DISPUTES" : "CONFIRMS";

export interface DeskDeps { config: Config; store: Store; auth: TokenAuth; login: (seat: Seat) => Promise<string> }

export async function createDesk({ config, store, auth, login }: DeskDeps) {
  if (config.mode !== "EMULATOR") throw new Error("The web desk is a demo and runs against the emulator only");
  const telephony = new FakeTelephony(config.webhookToken), tasks = new MemoryTaskQueue();
  // The demo clock starts at 10:30 IST today (inside the calling window) and only jumps forward.
  let skew = Date.parse(new Date().toISOString().slice(0, 10) + "T05:00:00.000Z") - Date.now();
  const clock = () => new Date(Date.now() + skew).toISOString();
  const app = await buildApp({ config, store, auth, telephony, tasks, clock, rate: 2000 });
  const phone = new MockPhone(app, telephony, config.webhookToken, new Proxy({}, { get: (_target, number) => personaFor(String(number)) }));

  async function playCalls() {
    const before = { calls: telephony.calls.length, sms: telephony.sms.length };
    const end = Date.parse(clock()) + 3 * 86_400_000;
    for (let step = 0; step < 500; step++) {
      const next = tasks.pending().filter(task => Date.parse(task.at) <= end).sort((a, b) => a.at.localeCompare(b.at))[0];
      if (!next) break;
      skew = Math.max(skew, Date.parse(next.at) - Date.now());
      for (const task of tasks.take(clock())) {
        await app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": config.webhookToken }, payload: task });
      }
      await phone.run();
    }
    // Counts only: numbers never leave the server.
    return { calls: telephony.calls.length - before.calls, sms: telephony.sms.length - before.sms };
  }

  const reply = (response: ServerResponse, status: number, type: string, body: string | Buffer) => {
    response.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'" });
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
    if (!/^(127\.0\.0\.1|localhost):\d{1,5}$/.test(host) || (request.headers.origin && request.headers.origin !== "http://" + host)) {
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
    if (method === "POST" && url.pathname === "/demo/login") {
      const seat = (JSON.parse((await body(request)).toString() || "{}") as { seat?: Seat }).seat;
      if (!seat || !seats.includes(seat)) return json(response, 400, { error: { code: "INVALID_REQUEST" } });
      return json(response, 200, { token: await login(seat), org: demoOrg });
    }
    if (method === "POST" && url.pathname === "/demo/calls") {
      await auth.verify((request.headers.authorization ?? "").replace(/^Bearer /, ""));
      return json(response, 200, await playCalls());
    }
    // Only staff and public routes: webhooks and internal task delivery are not reachable from the browser.
    if (!url.pathname.startsWith("/v1/orgs/") && !url.pathname.startsWith("/v1/public/")) return json(response, 404, { error: { code: "NOT_FOUND" } });
    const headers: Record<string, string> = { host: "127.0.0.1" };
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

if (process.argv[1]?.replaceAll("\\", "/").endsWith("desk-web/server.ts")) {
  const config = loadConfig();
  if (config.mode !== "EMULATOR") throw new Error("The web desk is a demo and runs against the emulator only");
  const firebase = firebaseServices(config.projectId, true);
  // Three seats the v1 seed does not create; `npm run desk:web` seeds the rest first.
  for (const [seat, role] of [["central", "CENTRAL_REVIEWER"], ["safety", "SAFETY_LEAD"], ["partner", "DLSA_PARTNER"]] as const) {
    const uid = "demo-" + seat, user = { email: uid + "@lira.invalid", emailVerified: true, password: demoPassword };
    await firebase.auth.createUser({ uid, ...user }).catch(() => firebase.auth.updateUser(uid, user));
    await firebase.store.transaction(async tx => { tx.put(orgPath(demoOrg) + "/members/" + uid, { uid, role, active: true }); });
  }
  const email = (seat: Seat) => seat === "central" || seat === "safety" || seat === "partner" ? "demo-" + seat + "@lira.invalid" : demoEmail(seat);
  const desk = await createDesk({ config, store: firebase.store, auth: firebase.tokenAuth,
    login: seat => signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST!, email(seat), demoPassword) });
  const port = Number(process.env.LIRA_DESK_WEB_PORT ?? "4310");
  desk.server.listen(port, "127.0.0.1", () => console.log("\nLiRA staff desk (fictional data only): http://127.0.0.1:" + port + "\nPress Ctrl+C to stop."));
  const stop = () => { void desk.close().then(() => deleteApp(firebase.app)); };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
