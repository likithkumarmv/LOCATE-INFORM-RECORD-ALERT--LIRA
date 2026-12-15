import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { createDesk } from "../apps/desk-web/server.js";
import { loadConfig } from "../apps/api/config.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { casePath, orgPath } from "../apps/api/core.js";
import type { CaseRecord } from "../packages/contracts/model.js";
import { fixturePack } from "../packs/karnataka.js";

const org = "lira-demo", uid = "demo-central", token = "private-voice-synthetic-token-aaaaaaaaaaaaaaaa";
const operatorToken = "offline-operator-synthetic-token-aaaaaaaaaaaaaaaa";
const store = new MemoryStore();
await store.transaction(async tx => {
  tx.put(orgPath(org) + "/members/" + uid, { uid, role: "CENTRAL_REVIEWER", active: true });
  tx.put(orgPath(org) + "/members/demo-operator", { uid: "demo-operator", role: "OPERATOR", active: true });
  tx.put(orgPath(org) + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
  tx.put(orgPath(org) + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
});
const desk = await createDesk({ store, config: loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" }),
  auth: { async verify(given) { assert(given === token || given === operatorToken); return given === token ? uid : "demo-operator"; } },
  accounts: { async signIn() { return token; }, async sendReset() {}, async claim() { return uid; }, async uidFor() { return uid; }, async email() { return "fixture@example.test"; } } });
await new Promise<void>(done => desk.server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + (desk.server.address() as { port: number }).port;
async function call(path: string, body?: object, version?: number, actor = token) {
  const response = await fetch(origin + path, { method: body ? "POST" : "GET", headers: { authorization: "Bearer " + actor,
    ...(body ? { "content-type": "application/json", "idempotency-key": randomUUID() } : {}),
    ...(version ? { "if-match": '"v' + version + '"' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  assert(response.ok, await response.clone().text());
  return response.json();
}
let browser;
try {
  const orgUrl = "/v1/orgs/" + org;
  const created = await call(orgUrl + "/cases", { goal: "inherit", locale: "en", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" }, undefined, operatorToken);
  const base = orgUrl + "/cases/" + created.id;
  await store.transaction(async tx => {
    const path = casePath(org, created.id);
    const row = await tx.get<CaseRecord>(path);
    assert(row);
    tx.put(path, { ...row, assigned: ["demo-operator", uid] });
  });
  const version = async () => (await call(base + "/readiness")).version as number;
  const profile = { state: "KA", landRegistryType: "BHOOMI_RTC", agricultural: true, forgerySuspected: false,
    notarisedRelinquishment: false, willShareOverOneThird: false, deceasedUnmutated: false };
  browser = await chromium.launch({ headless: true, executablePath: ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", chromium.executablePath()].find(existsSync) });
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ token, uid, org }) => {
    sessionStorage.setItem("session", JSON.stringify({ token, uid, org, role: "CENTRAL_REVIEWER" }));
    localStorage.setItem("lang", "en");
  }, { token, uid, org });
  // Pass a browser script directly so it holds no compiler helpers from this Node process.
  await page.addInitScript(`
    class TestRecognizer {
      static async available(options) {
        if (!options.processLocally) throw new Error("Cloud recognition requested");
        return options.langs[0] === "en-IN" ? "available" : "unavailable";
      }
      processLocally = false;
      onresult;
      onend;
      start() {
        if (!this.processLocally) throw new Error("Cloud recognition started");
        setTimeout(() => { this.onresult?.({ results: [[{ transcript: "A sister may be missing." }]] }); this.onend?.(); }, 5);
      }
      abort() { this.onend?.(); }
    }
    Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: TestRecognizer });
  `);
  await page.goto(origin + "/#/case/" + created.id + "/land");
  await page.getByText("State preparation · Karnataka", { exact: true }).waitFor();
  await page.locator("summary").filter({ hasText: "Offline drafts" }).click();
  const passphrase = "test draft unlocked only here";
  await page.getByLabel("Draft passphrase").fill(passphrase);
  await page.getByLabel("Save supported forms as encrypted drafts").check();
  const profileForm = page.locator("select[name=state]").locator("xpath=ancestor::form");
  await profileForm.locator("xpath=ancestor::details/summary").click();
  await profileForm.locator("select[name=state]").selectOption("TS");
  await page.context().setOffline(true);
  await profileForm.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Draft encrypted on this device.", { exact: false }).waitFor();
  assert.equal((await call(base + "/upgrades")).jurisdiction.state, "KA");
  await page.context().setOffline(false);
  await call(base + "/land-profile", profile, await version());
  await page.reload();
  await page.getByRole("button", { name: "Sync draft" }).waitFor();
  await page.getByLabel("Draft passphrase").fill(passphrase);
  await page.getByRole("button", { name: "Sync draft" }).click();
  await page.getByText("The case changed.", { exact: false }).waitFor();
  await page.getByText("Saved draft", { exact: true }).waitFor();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Apply draft to reviewed version" }).click();
  await page.getByText("Draft synced.", { exact: true }).waitFor();
  await page.getByText("State preparation · Telangana", { exact: true }).waitFor();
  assert.equal((await call(base + "/upgrades")).profile.landRegistryType, "STATE_ROR");
  assert.equal(await page.getByRole("button", { name: "Sync draft" }).count(), 0);

  await call(base + "/sources/fixture", { fixtureId: "rtc-clean-v1" }, await version(), operatorToken);
  await page.reload();
  const review = page.locator("summary").filter({ hasText: "Compare the holder, parcel and extent" });
  await review.click();
  const check = review.locator("xpath=..");
  const choice = check.getByLabel("Source checked");
  const firstOption = await choice.locator("option").nth(1).getAttribute("value");
  assert(firstOption);
  await choice.selectOption(firstOption);
  await check.getByLabel("I checked this step", { exact: false }).check();
  await check.getByRole("button", { name: "Save", exact: true }).click();
  await review.filter({ hasText: "Reviewed" }).waitFor();

  await page.goto(origin + "/#/case/" + created.id + "/assist");
  const outbound: string[] = [];
  page.on("request", request => { if (request.method() === "POST") outbound.push(request.url()); });
  const start = page.getByRole("button", { name: "Start private transcription" });
  assert.equal(await start.isDisabled(), true);
  await page.getByLabel("Speech language").selectOption("en");
  await page.getByLabel("The speaker agrees", { exact: false }).check();
  await start.click();
  await page.getByText("Family relationship mentioned.", { exact: false }).waitFor({ timeout: 5000 }).catch(async error => {
    const voice = start.locator("xpath=../..");
    throw new Error(await voice.innerText(), { cause: error });
  });
  assert.equal(await page.getByLabel("Transcript for local review").inputValue(), "A sister may be missing.");
  await page.getByRole("button", { name: "Stop and clear" }).click();
  assert.equal(await page.getByLabel("Transcript for local review").inputValue(), "");
  await page.getByLabel("Speech language").selectOption("kn");
  await page.getByLabel("The speaker agrees", { exact: false }).check();
  await start.click();
  await page.getByText("An on-device pack is unavailable", { exact: false }).waitFor();
  assert.deepEqual(outbound, []);
  assert.deepEqual(errors, []);

  const records = await browser.newPage();
  await records.addInitScript(({ token, org }) => {
    sessionStorage.setItem("session", JSON.stringify({ token, org, role: "OPERATOR", uid: "demo-operator" }));
    localStorage.setItem("lang", "en");
  }, { token: operatorToken, org });
  await records.goto(origin + "/#/case/" + created.id + "/records");
  const picker = records.getByLabel("Choose or photograph the record");
  await picker.waitFor();
  await records.locator("summary").filter({ hasText: "Offline drafts" }).click();
  await records.getByLabel("Draft passphrase").fill(passphrase);
  await records.getByLabel("Save supported forms as encrypted drafts").check();
  await records.context().setOffline(true);
  await picker.setInputFiles("fixtures/assets/kannada-mutation-scan.png");
  await records.getByText("Original selected file SHA-256", { exact: false }).waitFor();
  await records.locator("canvas.masker").waitFor();
  await records.getByLabel("Every Aadhaar number and QR code is covered").check();
  await records.getByRole("button", { name: "Prepare manual reading" }).click();
  await records.locator("input[name=membersOnDocument]").fill("2");
  await records.getByLabel("I checked the information entered above", { exact: false }).check();
  await records.getByRole("button", { name: "Save the values" }).click();
  await records.getByText("Draft encrypted on this device.", { exact: false }).waitFor();
  await records.context().setOffline(false);
  await records.getByRole("button", { name: "Sync draft" }).click();
  await records.getByText("Draft synced.", { exact: true }).waitFor();
  const { documents } = await call(base + "/upgrades");
  assert.equal(documents.length, 1);
  assert.equal(documents[0].structuredFields.membersOnDocument, 2);
  assert.equal(documents[0].sourceReviewConfirmed, true);
  assert.equal(documents[0].sourceCapture.assurance, "CLIENT_REPORTED_UNVERIFIED");
  assert.notEqual(documents[0].sourceCapture.sha256, documents[0].sha256Hash);
  console.log("Passed offline land and document sync, reload, conflict review, state review, and consent and language gates with a simulated on-device recognizer.");
} finally { await browser?.close(); await desk.close(); }
