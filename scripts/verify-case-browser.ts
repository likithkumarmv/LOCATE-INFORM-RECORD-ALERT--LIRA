import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { createDesk } from "../apps/desk-web/server.js";
import { loadConfig } from "../apps/api/config.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";
import { orgPath } from "../apps/api/core.js";
const store = new MemoryStore(), org = "lira-demo", token = "browser-synthetic-token-aaaaaaaaaaaaaaaaaaaa", centralToken = "browser-central-token-aaaaaaaaaaaaaaaaaaaa";
await store.transaction(async tx => {
  tx.put(orgPath(org) + "/members/demo-operator", { uid: "demo-operator", role: "OPERATOR", active: true });
  tx.put(orgPath(org) + "/members/demo-central", { uid: "demo-central", role: "CENTRAL_REVIEWER", active: true });
  tx.put(orgPath(org) + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
  tx.put(orgPath(org) + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
});
const desk = await createDesk({ store, config: loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" }),
  auth: { async verify(given) { assert.ok(given === token || given === centralToken); return given === centralToken ? "demo-central" : "demo-operator"; } },
  accounts: { async signIn() { return token; }, async sendReset() {}, async claim() { return "demo-operator"; }, async uidFor() { return "demo-operator"; }, async email() { return "synthetic@example.test"; } } });
await new Promise<void>(done => desk.server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + (desk.server.address() as { port: number }).port;
let browser;
try {
  const made = await fetch(origin + "/v1/orgs/" + org + "/cases", { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json", "idempotency-key": "synthetic-browser-case" },
    body: JSON.stringify({ goal: "inherit", locale: "en", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" }) });
  assert.equal(made.status, 201, await made.clone().text());
  const { id } = await made.json() as { id: string };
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
  const page = await browser.newPage();
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ token, org }) => { sessionStorage.setItem("session", JSON.stringify({ token, org, role: "CENTRAL_REVIEWER", uid: "demo-central", practice: true })); localStorage.setItem("lang", "en"); }, { token: centralToken, org });
  await page.goto(origin + "/#/case/" + id + "/land");
  await page.getByText("Land rights digital twin", { exact: true }).waitFor();
  await page.getByText("Four separate goals", { exact: true }).waitFor();
  await page.getByText("Household action and expense sheet", { exact: true }).waitFor();
  await page.getByLabel("Travel estimate").fill("250");
  await page.getByText("Estimated household expense ₹250", { exact: true }).waitFor();
  await page.getByLabel("Optional appraisal estimate").fill("3000");
  await page.getByText(/Potentially deferred ₹3,000/).waitFor();
  await page.getByText("Check family understanding", { exact: true }).click();
  await page.getByLabel("Family understanding answer").selectOption("PAY_NOW");
  await page.getByText("Review the recommendation with an assisted reader before proceeding").waitFor();
  for (const label of ["Early detection from a life event", "State expansion readiness", "Collective resolution · synthetic village example", "Shared source review · organization cases", "Successful valuation example · synthetic",
    "Institutional ROI", "Manual preparation comparison", "Government return reasons", "Multi-family consequence preview", "Minimum safe expense plan", "Case valuation range",
    "Alternative resolution paths", "Reported cultivation history", "Private co-heir participation", "Government intervention prioritization", "Conflicting office requirements", "Independent outcome benchmark", "Institutional renewal analysis"]) {
    assert.equal(await page.getByText(label, { exact: true }).count(), 1, label);
  }
  await page.getByText("Collective resolution · synthetic village example", { exact: true }).click();
  await page.getByLabel("Intervention choice").selectOption("SKETCH");
  await page.getByText(/Review shared sketch · 4 of 6 can reach next review/).waitFor();
  await page.getByRole("button", { name: "Compare scenarios" }).click();
  await page.getByText("Hypothetical change", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Record current evidence baseline" }).click();
  await page.getByText(/Evidence recorded /).waitFor();
  assert.equal(errors.length, 0, errors.join("\n"));
  const operatorPage = await browser.newPage();
  await operatorPage.addInitScript(({ token, org }) => { sessionStorage.setItem("session", JSON.stringify({ token, org, role: "OPERATOR", uid: "demo-operator", practice: true })); localStorage.setItem("lang", "en"); }, { token, org });
  await operatorPage.goto(origin + "/#/case/" + id + "/land");
  const input = operatorPage.locator('input[name="guidanceSource"]');
  await input.fill("Synthetic offline draft");
  const form = input.locator("xpath=ancestor::form");
  await form.getByRole("button", { name: "Save practice draft" }).click();
  await input.fill("");
  await form.getByRole("button", { name: "Restore practice draft" }).click();
  assert.equal(await input.inputValue(), "Synthetic offline draft");
  mkdirSync("artifacts/browser", { recursive: true });
  await page.screenshot({ path: "artifacts/browser/case-twin.png", fullPage: true });
  console.log("PASS authenticated synthetic case, scenario comparison, evidence baseline and practice draft restoration");
} finally { await browser?.close(); await desk.close(); }
