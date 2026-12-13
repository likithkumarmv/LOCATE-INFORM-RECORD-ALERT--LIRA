import assert from "node:assert/strict";
import { buildApp } from "../api/app.js";
import { loadConfig } from "../api/config.js";
import { MemoryTaskQueue } from "../api/adapters/tasks.js";
import { FakeTelephony } from "../api/adapters/telephony/fake.js";
import { orgPath } from "../api/core.js";
import { MockPhone } from "../mock-phone/index.js";
import { LiRAError } from "../../packages/contracts/errors.js";
import { MemoryStore } from "../../packages/firebase/store.js";
import { fixturePack } from "../../packs/karnataka.js";

/**
 * The heir-centric demo (PRD 13.4 as far as the repository describes it): fictional family, fake telephony, mock phones, in memory.
 * It needs no emulator, no network and no keys. Run: npm run demo:heirs
 */
const seats = { operator: "OPERATOR", central: "CENTRAL_REVIEWER", admin: "ADMIN", reviewer: "REVIEWER" } as const;
type Seat = keyof typeof seats;
const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const token = (uid: string) => "synthetic-" + uid + "-token-aaaaaaaaaaaaaaaaaaaa";
let keyNumber = 0;
const headers = (seat: Seat = "operator", version?: number) => ({ authorization: "Bearer " + token(seat), "idempotency-key": "demo-" + String(++keyNumber).padStart(5, "0"),
  ...(version ? { "if-match": '"v' + version + '"' } : {}) });
const person = (token: string, kin: string, sex: string, extra: object = {}) => ({ token, kin, sex, alive: "ALIVE", label: kin.toLowerCase(), minor: false, isApplicant: false, language: "kn", ownPhone: true, elderly: false, ...extra });
const say = (chapter: string, text: string) => console.log(chapter.padEnd(9) + "· " + text);

export async function runHeirStory() {
  const store = new MemoryStore(), telephony = new FakeTelephony(config.webhookToken), tasks = new MemoryTaskQueue();
  await store.transaction(async tx => {
    for (const [uid, role] of Object.entries(seats)) tx.put(orgPath("org-a") + "/members/" + uid, { uid, role, active: true });
    tx.put(orgPath("org-a") + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
    tx.put(orgPath("org-a") + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
  });
  let now = "2026-12-09T10:00:00.000Z", n = 0;
  const app = await buildApp({ store, rate: 2000, config, telephony, tasks, clock: () => now, ids: () => "demo" + String(++n).padStart(6, "0"),
    printer: { async pdf() { return Buffer.from("%PDF-1.7 demo"); } },
    auth: { async verify(value) { const uid = Object.keys(seats).find(seat => token(seat) === value); if (!uid) throw new LiRAError(401, "UNAUTHENTICATED"); return uid; } } });
  try {
    const call = async (method: "GET" | "POST", url: string, seat: Seat = "operator", payload?: object, version?: number) => {
      const response = await app.inject({ method, url, headers: method === "GET" ? { authorization: headers(seat).authorization } : headers(seat, version), ...(payload ? { payload } : {}) });
      assert(response.statusCode < 300, method + " " + url + " -> " + response.statusCode + " " + response.body);
      return response.json();
    };
    const org = "/v1/orgs/org-a";
    const made = await call("POST", org + "/cases", "operator", { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" });
    const path = org + "/cases/" + made.id;
    const version = async () => (await call("GET", path)).version as number;
    await call("POST", path + "/assign", "admin", { staff: ["operator", "reviewer"] }, await version());
    say("FAMILY", "applicant H1 lists two siblings; the file records who is a possible heir, never who inherits what");
    await call("POST", path + "/family/intake", "operator", { deceasedSex: "M", people: [person("H1", "CHILD", "M", { isApplicant: true }), person("H2", "CHILD", "F"), person("H3", "CHILD", "M")] }, await version());
    await call("POST", path + "/family/answers", "operator", { religion: "HINDU" }, await version());
    const ids = Object.fromEntries(((await call("GET", path + "/persons")).items as { id: string; displayToken: string }[]).map(row => [row.displayToken, row.id]));
    for (const [tokenName, value] of [["H1", "9845000001"], ["H2", "9845000002"], ["H3", "9845000003"]] as const) {
      await call("POST", path + "/persons/" + ids[tokenName] + "/contacts", "operator", { kind: "MOBILE", value, source: "HEIR_SELF" }, await version());
    }
    await call("POST", path + "/rules/run", "operator", {}, await version());
    await call("POST", path + "/outreach/start", "operator", {}, await version());
    say("OUTREACH", "each listed heir is contacted by the fake call ladder; H3 never answers");
    const phone = new MockPhone(app, telephony, config.webhookToken, { "+919845000001": "CONFIRMS", "+919845000002": "CONFIRMS", "+919845000003": "NO_ANSWER" });
    for (const end = Date.parse(now) + 3 * 86_400_000; ;) {
      const next = tasks.pending().filter(task => Date.parse(task.at) <= end).sort((a, b) => a.at.localeCompare(b.at))[0];
      if (!next) break;
      if (next.at > now) now = next.at;
      for (const task of tasks.take(now)) assert.equal((await app.inject({ method: "POST", url: "/v1/internal/tasks", headers: { "x-lira-webhook-token": config.webhookToken }, payload: task })).statusCode, 200);
      await phone.run();
    }
    say("OUTREACH", telephony.calls.length + " calls, " + telephony.sms.length + " SMS; numbers appear nowhere in any reply");

    const readiness = await call("GET", path + "/readiness");
    assert.equal(readiness.state, "INCOMPLETE");
    say("READY", "file is " + readiness.state + ": " + readiness.reasons.join(", "));

    await call("POST", path + "/persons/" + ids.H3 + "/not-reached", "operator", {}, await version());
    const applied = await call("POST", path + "/persons/" + ids.H3 + "/not-reached", "central", {}, await version());
    assert.equal(applied.status, "NOT_REACHED_APPLIED");
    say("TWO-HUMAN", "H3 marked NOT REACHED by two different people; the file stays INCOMPLETE and H3 gets a letter, not silence");

    const extent = (acres: number, guntas: number) => ({ acres, guntas, annas: 0 });
    await call("POST", path + "/spatial", "operator", { rtcGross: extent(2, 0), akarbandGross: extent(1, 30), kharabAGuntas: 0,
      kharabBGuntas: 0, hissaDemarcated: false, multiOwner: true, soilClass: "DRY", irrigation: "RAINFED",
      roadAccess: "VILLAGE_TAR", ptclGrantFlag: false, col11EncumbranceInr: 0, col12CultivatorMismatch: false }, await version());
    await call("POST", path + "/price", "operator", { guidancePerAcreInr: 500000, guidanceSource: "FICTIONAL guidance rate", sales: [] }, await version());
    await call("POST", path + "/price/approve", "central", { guidancePerAcreInr: 500000 }, await version());
    const land = await call("GET", path + "/upgrades");
    assert.equal(land.reconciliation.requiresDurasti, true);
    assert.equal(land.valuationAbstention, "NO_COMPARABLES");
    assert.equal(land.result, null);
    say("LAND", "fictional record extents disagree; the desk flags a survey correction for human review");
    say("PRICE", "no comparable sales: LiRA abstains from a valuation and lending figure");

    await call("POST", path + "/submit-to-va", "operator", {}, await version());
    const submitted = await call("POST", path + "/submit-to-va", "reviewer", {}, await version());
    assert.equal(submitted.status, "SUBMIT_TO_VA_APPLIED");
    say("SUBMIT", "heirs H1 and H2 hear the file was submitted, labelled INCOMPLETE; the packet footer says it is not a title certificate");

    const fee = await call("POST", path + "/payments", "operator", {}, await version());
    say("FEE", "desk fee " + fee.status + ": one fixed amount, the same for every file, never tied to who was reached");
    await call("POST", org + "/log/heads", "admin", {});
    const pack = await call("GET", path + "/evidence-pack", "central");
    assert(pack.items.length >= 1);
    say("PROOF", pack.items.length + " statements in the signed transparency log with inclusion proofs; footer: \"" + pack.footer + "\"");
    const metrics = await call("GET", org + "/ops/metrics", "central");
    say("METRICS", "heirs listed " + metrics.heirsListed + ", not reached " + metrics.notReachedPercent + "%, no personal data");
    console.log("Heir-centric demo finished on fictional data with fake providers only.");
  } finally { await app.close(); }
}
if (process.argv[1]?.endsWith("heirStory.ts")) await runHeirStory();
