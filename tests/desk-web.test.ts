import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { request as httpRequest } from "node:http";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createDesk, seats, type Seat } from "../apps/desk-web/server.js";
import { loadConfig } from "../apps/api/config.js";
import { orgPath } from "../apps/api/core.js";
import { LiRAError } from "../packages/contracts/errors.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";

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
  const desk = await createDesk({ config, store, login: async seat => token(seat),
    auth: { async verify(value) { const seat = seats.find(item => token(item) === value); if (!seat) throw new LiRAError(401, "UNAUTHENTICATED"); return "demo-" + seat; } } });
  await new Promise<void>(resolve => desk.server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + (desk.server.address() as AddressInfo).port;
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
    assert((await call("operator", "/demo/calls", {})).calls > 0);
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
    assert.equal((await call("operator", path + "/payments", {}, await version())).status, "PAYMENT_PAID");
    await call("operator", path + "/payments");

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
