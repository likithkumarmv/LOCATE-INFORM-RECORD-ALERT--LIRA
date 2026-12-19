import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createDesk } from "../apps/desk-web/server.js";
import { loadConfig } from "../apps/api/config.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";
import { orgPath } from "../apps/api/core.js";
const store = new MemoryStore(), org = "lira-demo", token = "browser-synthetic-token-aaaaaaaaaaaaaaaaaaaa";
const liveAgent = process.argv.includes("--live-agent");
const config = liveAgent
  ? loadConfig({ ...process.env, LIRA_TWILIO_ACCOUNT_SID: "", LIRA_BOLNA_API_KEY: "", LIRA_PUBLIC_URL: "" })
  : loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
if (liveAgent) assert(config.mode === "HOSTED_FIXTURE" && config.ai.live && !config.twilio && !config.bolna, "Live-agent rehearsal requires fictional credentials and no calling");
await store.transaction(async tx => {
  tx.put(orgPath(org) + "/members/demo-operator", { uid: "demo-operator", role: "OPERATOR", active: true });
  tx.put(orgPath(org) + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
  tx.put(orgPath(org) + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
});
const listeningPort = liveAgent ? 4320 : 0;
if (liveAgent) config.hosts.push("127.0.0.1:" + listeningPort);
const desk = await createDesk({ store, config,
  auth: { async verify(given) { assert.equal(given, token); return "demo-operator"; } },
  accounts: { async signIn() { return token; }, async sendReset() {}, async claim() { return "demo-operator"; }, async uidFor() { return "demo-operator"; }, async email() { return "synthetic@example.test"; } } });
await new Promise<void>(done => desk.server.listen(listeningPort, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + (desk.server.address() as { port: number }).port;
let browser;
let context;
mkdirSync("artifacts/hackathon", { recursive: true });
if (liveAgent) {
  try {
    const headers = { authorization: "Bearer " + token, "content-type": "application/json" };
    const cases = origin + "/v1/orgs/" + org + "/cases";
    const made = await fetch(cases, { method: "POST", headers: { ...headers, "idempotency-key": "live-agent-rehearsal" },
      body: JSON.stringify({ goal: "inherit", locale: "en", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1",
        parcel: { district: "Demo", taluk: "Demo", hobli: "Demo", village: "Fictional Village", surveyNumber: "991205", hissaNumber: "1" } }) });
    assert.equal(made.status, 201, await made.clone().text());
    const record = await made.json() as { id: string; version: number };
    const url = cases + "/" + record.id + "/agent-work";
    const ran = await fetch(url, { method: "POST", headers: { ...headers, "idempotency-key": "live-agent-rehearsal-run", "if-match": '"v' + record.version + '"' }, body: "{}" });
    assert(ran.ok, await ran.clone().text());
    const result = await (await fetch(url, { headers })).json() as { latest: { activity: { agent: string; transport?: string; status: string; cached?: boolean }[] } };
    assert(result.latest.activity.some(row => row.agent === "case_planner" && row.transport === "LYZR" && row.status === "VALIDATED" && !row.cached),
      JSON.stringify(result.latest.activity));
    console.log(JSON.stringify(result.latest.activity.map(({ agent, status, transport, cached }) => ({ agent, status, transport, cached }))));
  } finally {
    await desk.close();
  }
} else {
try {
  const made = await fetch(origin + "/v1/orgs/" + org + "/cases", { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json", "idempotency-key": "synthetic-browser-case" },
    body: JSON.stringify({ goal: "inherit", locale: "en", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" }) });
  assert.equal(made.status, 201, await made.clone().text());
  const { id } = await made.json() as { id: string };
  const base = "/v1/orgs/" + org + "/cases/" + id;
  const send = async (suffix: string, body: object) => {
    const readiness = await (await fetch(origin + base + "/readiness", { headers: { authorization: "Bearer " + token } })).json() as { version: number };
    const response = await fetch(origin + base + suffix, { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json", "idempotency-key": crypto.randomUUID(), "if-match": '"v' + readiness.version + '"' }, body: JSON.stringify(body) });
    assert(response.ok, suffix + " " + await response.clone().text()); return response.json();
  };
  await send("/family/intake", { deceasedSex: "M", people: ["H1", "H2", "H3"].map((token, i) => ({ token, kin: "CHILD", sex: i === 1 ? "F" : "M", alive: "ALIVE", label: "child", minor: false, isApplicant: i === 0, language: "en", ownPhone: true, elderly: false })) });
  await send("/spatial", { rtcGross: { acres: 2, guntas: 0, annas: 0 }, akarbandGross: { acres: 1, guntas: 30, annas: 0 }, kharabAGuntas: 0, kharabBGuntas: 0,
    hissaDemarcated: false, multiOwner: true, soilClass: "DRY", irrigation: "RAINFED", roadAccess: "VILLAGE_TAR", ptclGrantFlag: false, col11EncumbranceInr: 100000, col12CultivatorMismatch: false,
    parcel: { district: "Demo", taluk: "Demo", hobli: "Demo", village: "Synthetic Village", surveyNumber: "42", hissaNumber: "1" } });
  await send("/price", { guidancePerAcreInr: 500000, guidanceSource: "SYNTHETIC DEMO ONLY", sales: [] });
  const latencies: number[] = [];
  await Promise.all(Array.from({ length: 100 }, async () => {
    const start = performance.now();
    const response = await fetch(origin + "/v1/orgs/" + org + "/cases/" + id + "/readiness", { headers: { authorization: "Bearer " + token } });
    assert.equal(response.status, 200);
    await response.json(); latencies.push(performance.now() - start);
  }));
  latencies.sort((a, b) => a - b);
  console.log(JSON.stringify({ syntheticConcurrentReads: 100, p95Milliseconds: Math.round(latencies[94]!), backend: "MemoryStore", note: "Local burst only. Not production capacity or Firestore throughput." }));
  browser = await chromium.launch({ headless: true, executablePath: ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", chromium.executablePath()].find(existsSync) });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: "artifacts/hackathon/raw-video", size: { width: 1440, height: 900 } } });
  const page = await context.newPage();
  const caption = async (message: string) => {
    await page.evaluate(message => { let banner = document.getElementById("demo-caption"); if (!banner) { banner = document.createElement("div"); banner.id = "demo-caption"; document.body.append(banner); }
      banner.textContent = "SYNTHETIC DEMO · " + message; banner.style.cssText = "position:fixed;bottom:18px;left:5%;width:90%;padding:16px;background:#132a28;color:white;border:2px solid #e7c46d;border-radius:12px;font:20px system-ui;z-index:99999;box-sizing:border-box;text-align:center";
    }, message);
    await page.waitForTimeout(3000);
  };
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ token, org }) => { sessionStorage.setItem("session", JSON.stringify({ token, org, role: "OPERATOR", uid: "demo-operator", practice: true })); localStorage.setItem("lang", "en"); }, { token, org });
  await page.goto(origin + "/#/cases");
  const prepare = page.getByRole("button", { name: "Prepare showcase cases" });
  await prepare.click();
  const titles = ["Inheritance · Possible missing heir", "Sale · Conflicting parcel extents", "Agricultural loan · Existing charge"];
  const links = await Promise.all(titles.map(async name => {
    const link = page.getByRole("link", { name, exact: true });
    await link.waitFor({ timeout: 15_000 });
    return link.getAttribute("href");
  }));
  assert.equal(new Set(links).size, 3);
  await prepare.click();
  await page.getByRole("button", { name: "Preparing cases…" }).waitFor({ state: "hidden" });
  assert.equal(await page.getByRole("alert").count(), 0);
  await page.goto(origin + links[0]!.replace("/overview", "/statements"));
  await page.getByText("Simulated call statement", { exact: true }).waitFor();
  await page.getByText("Show sample answers", { exact: true }).click();
  await page.getByText("Sample read-back: LiRA repeats the answers and the heir confirms them.", { exact: true }).waitFor();
  assert.equal(await page.getByText("Recorded", { exact: true }).count(), 0);
  await page.reload();
  await page.getByText("Show sample answers", { exact: true }).waitFor();
  assert.equal(await page.getByText("Recorded", { exact: true }).count(), 0);
  await page.goto(origin + links[0]);
  await page.getByRole("button", { name: "Let the agent work" }).click();
  await page.getByText("Simulated agent", { exact: false }).first().waitFor();
  console.log("PASS three staff showcase cases and case agent activity");
  await page.goto(origin + "/#/case/" + id + "/land");
  await page.getByText("Land rights digital twin", { exact: true }).waitFor();
  await page.getByText("Financial opportunity finder", { exact: true }).waitFor();
  await page.getByText("Closure verification", { exact: true }).waitFor();
  await page.getByText("Collective resolution · synthetic village example", { exact: true }).click();
  await page.getByText("8 linked files", { exact: false }).waitFor();
  await caption("LOCATE — three reported heirs, one parcel and conflicting recorded extents");
  await page.getByText("Land rights digital twin", { exact: true }).scrollIntoViewIfNeeded();
  await caption("INFORM — compare hypothetical changes without altering the saved case");
  await page.getByRole("button", { name: "Compare scenarios" }).click();
  await page.getByText("Hypothetical change", { exact: true }).waitFor();
  await page.getByText("Hypothetical change", { exact: true }).scrollIntoViewIfNeeded();
  await caption("A possible missing heir adds a review step. Existing restrictions remain.");
  await page.getByRole("button", { name: "Record current evidence baseline" }).click();
  await page.getByText(/Evidence recorded /).waitFor();
  await page.getByText(/Evidence recorded /).scrollIntoViewIfNeeded();
  await caption("RECORD — preserve an evidence baseline and snapshot history");
  await send("/filing", { courtSearch: true });
  await page.reload();
  await page.getByText("Recorded evidence changed.", { exact: false }).first().waitFor();
  await page.getByText("Recorded evidence changed.", { exact: false }).first().scrollIntoViewIfNeeded();
  await caption("ALERT — changed evidence flags the previous plan, packet and simulation for review");
  assert.equal(errors.length, 0, errors.join("\n"));
  const input = page.locator('input[name="guidanceSource"]');
  await input.fill("Synthetic offline draft");
  const form = input.locator("xpath=ancestor::form");
  await form.getByRole("button", { name: "Save practice draft" }).click();
  await input.fill("");
  await form.getByRole("button", { name: "Restore practice draft" }).click();
  assert.equal(await input.inputValue(), "Synthetic offline draft");
  mkdirSync("artifacts/browser", { recursive: true });
  await caption("Practice drafts survive in this tab. No live calls, messages or government submissions were used.");
  await page.screenshot({ path: "artifacts/hackathon/case-twin.png", fullPage: true });
  const video = page.video();
  await context.close(); context = undefined;
  assert(video); await video.saveAs("artifacts/hackathon/lira-demo.webm");
  writeFileSync("artifacts/hackathon/rehearsal.json", JSON.stringify({ synthetic: true, caseId: id, checks: ["reported family", "conflicting extents", "scenario comparison", "baseline history", "changed-evidence alerts", "practice draft restoration"], browserErrors: errors, concurrentReads: 100, p95Ms: Math.round(latencies[94]!), video: "lira-demo.webm" }, null, 2));
  console.log("PASS full synthetic Locate → Inform → Record → Alert rehearsal. Backup video artifacts/hackathon/lira-demo.webm");
} finally { await context?.close(); await browser?.close(); await desk.close(); }
}
