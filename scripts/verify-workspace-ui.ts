import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";
import { createDesk } from "../apps/desk-web/server.js";
import { loadConfig } from "../apps/api/config.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { fixturePack } from "../packs/karnataka.js";
import { orgPath } from "../apps/api/core.js";

const store = new MemoryStore();
const org = "lira-demo";
const operatorToken = "ui-operator-token-aaaaaaaaaaaaaaaaaaaa";
const adminToken = "ui-admin-token-aaaaaaaaaaaaaaaaaaaa";
await store.transaction(async tx => {
  tx.put(orgPath(org) + "/members/demo-operator", { uid: "demo-operator", role: "OPERATOR", active: true, email: "operator@example.test" });
  tx.put(orgPath(org) + "/members/demo-admin", { uid: "demo-admin", role: "ADMIN", active: true, email: "admin@example.test" });
  tx.put(orgPath(org) + "/packs/ka-demo", { id: "ka-demo", version: "ka-fictional-v1" });
  tx.put(orgPath(org) + "/packs/ka-demo/versions/ka-fictional-v1", fixturePack("2026-12-01", "2027-01-01"));
});
const desk = await createDesk({ store, config: loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" }),
  auth: { async verify(given) { assert.ok(given === operatorToken || given === adminToken); return given === adminToken ? "demo-admin" : "demo-operator"; } },
  accounts: { async signIn() { return operatorToken; }, async sendReset() {}, async claim() { return "demo-operator"; }, async uidFor() { return "demo-operator"; }, async email() { return "synthetic@example.test"; } } });
await new Promise<void>(done => desk.server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + (desk.server.address() as { port: number }).port;
let browser;
try {
  const made = await fetch(origin + "/v1/orgs/" + org + "/cases", { method: "POST", headers: { authorization: "Bearer " + operatorToken, "content-type": "application/json", "idempotency-key": "workspace-ui-case" },
    body: JSON.stringify({ goal: "inherit", locale: "en", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" }) });
  assert.equal(made.status, 201, await made.clone().text());
  const { id } = await made.json() as { id: string };
  browser = await chromium.launch({ headless: true, executablePath: ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", chromium.executablePath()].find(existsSync) });
  mkdirSync("artifacts/browser", { recursive: true });
  for (const [name, role, uid, token, path, width] of [
    ["cases-desktop", "OPERATOR", "demo-operator", operatorToken, "cases", 1440],
    ["cases-mobile", "OPERATOR", "demo-operator", operatorToken, "cases", 390],
    ["cases-narrow", "OPERATOR", "demo-operator", operatorToken, "cases", 320],
    ["admin-desktop", "ADMIN", "demo-admin", adminToken, "admin", 1440],
    ["admin-mobile", "ADMIN", "demo-admin", adminToken, "admin", 390],
    ["admin-narrow", "ADMIN", "demo-admin", adminToken, "admin", 320],
    ["case-desktop", "OPERATOR", "demo-operator", operatorToken, "case/" + id + "/overview", 1440],
    ["case-mobile", "OPERATOR", "demo-operator", operatorToken, "case/" + id + "/overview", 390],
    ["cases-dark", "OPERATOR", "demo-operator", operatorToken, "cases", 1440],
  ] as const) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(({ token, org, role, uid, theme }) => {
      sessionStorage.setItem("session", JSON.stringify({ token, org, role, uid, practice: true }));
      localStorage.setItem("lang", "en");
      localStorage.setItem("theme", theme);
    }, { token, org, role, uid, theme: name.endsWith("dark") ? "dark" : "light" });
    await page.goto(origin + "/#/" + path, { waitUntil: "networkidle" });
    await page.locator(".pagehead, .casehead").first().waitFor();
    if (name === "cases-desktop") {
      await page.getByRole("button", { name: "Explore land view" }).click();
      await page.locator(".realm .land3d").waitFor();
      await page.getByRole("button", { name: "Hide land view" }).click();
      assert.equal(await page.locator(".realm").count(), 0);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, name + " has " + overflow + "px horizontal overflow");
    assert.deepEqual(errors, [], name + " page errors");
    await page.screenshot({ path: "artifacts/browser/workspace-" + name + ".png", fullPage: true });
    await page.close();
  }
  const guest = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const guestErrors: string[] = [];
  const guestPosts: string[] = [];
  guest.on("pageerror", error => guestErrors.push(error.message));
  guest.on("request", request => { if (request.method() === "POST") guestPosts.push(request.url()); });
  await guest.addInitScript(() => { localStorage.setItem("lang", "en"); localStorage.setItem("theme", "light"); });
  await guest.goto(origin + "/#/", { waitUntil: "networkidle" });
  await guest.locator('a[href="#/demo"]').first().click();
  await guest.getByRole("heading", { name: "Experience LiRA, step by step" }).waitFor();
  await guest.getByRole("heading", { name: "You are handling this case" }).waitFor();
  const privacy = guest.locator(".demo-upgrades-preview");
  assert.match(await privacy.innerText(), /NEUTRAL PREVIEW/);
  await guest.getByRole("button", { name: "Show private preview" }).click();
  assert.match(await privacy.innerText(), /H2, a fictional family record/);
  await guest.getByRole("button", { name: "Show neutral notice" }).click();
  assert.doesNotMatch(await privacy.innerText(), /H2/);
  await guest.getByRole("button", { name: "Hash sample record" }).click();
  const hash = guest.locator(".demo-upgrades-hash code");
  await hash.waitFor();
  assert.equal(await hash.textContent(), createHash("sha256").update("LiRA fictional RTC sample | parcel DEMO-303 | area 2.14 acres").digest("hex"));
  await guest.locator(".demo-lab-records button").first().click();
  await guest.locator(".demo-lab-records button").nth(1).click();
  await guest.getByRole("button", { name: "Accept as settled" }).click();
  assert.match(await guest.locator(".demo-lab-feedback").innerText(), /hide the uncertainty/);
  await guest.getByRole("button", { name: "Flag for source review" }).click();
  await guest.locator(".demo-lab-persons button").nth(1).click();
  assert.match(await guest.locator(".demo-lab-feedback").innerText(), /not the next private contact/);
  await guest.locator(".demo-lab-persons button").first().click();
  await guest.getByRole("button", { name: "SMS" }).click();
  assert.match(await guest.locator(".demo-lab-message").innerText(), /NOT SENT/);
  await guest.getByRole("button", { name: "WhatsApp" }).click();
  await guest.getByRole("button", { name: "Start simulated call →" }).click();
  await guest.screenshot({ path: "artifacts/browser/public-demo-interactive-desktop.png", fullPage: true });
  await guest.locator(".demo-lab-keypad button").nth(2).click();
  assert.match(await guest.locator(".demo-lab-feedback").innerText(), /later call/);
  await guest.locator(".demo-lab-keypad button").first().click();
  await guest.getByRole("button", { name: "Read back and save simulated response →" }).click();
  assert.match(await guest.locator(".demo-lab-feedback").innerText(), /use the sample reply/);
  await guest.getByRole("button", { name: "Use example reply" }).click();
  await guest.getByRole("button", { name: "Read back and save simulated response →" }).click();
  await guest.getByRole("button", { name: /Mark H1 as the only heir/ }).click();
  assert.match(await guest.locator(".demo-lab-feedback").innerText(), /not identity proof/);
  await guest.getByRole("button", { name: /Keep incomplete; verify H2/ }).click();
  await guest.getByRole("heading", { name: "Keep incomplete; verify H2" }).waitFor();
  await guest.getByRole("button", { name: "Try the next case →" }).click();
  await guest.getByRole("heading", { name: "Land sale", exact: true }).first().waitFor();
  await guest.getByRole("button", { name: "Watch a guided tour" }).click();
  await guest.getByRole("button", { name: "1×" }).click();
  await guest.getByRole("heading", { name: "Land-backed borrowing", exact: true }).first().waitFor({ timeout: 35000 });
  assert.match(await guest.locator(".demo-step-count").innerText(), /Case 3 of 3/);
  await guest.goto(origin + "/#/demo/inherit", { waitUntil: "networkidle" });
  await guest.getByRole("heading", { name: "Experience LiRA, step by step" }).waitFor();
  await guest.getByRole("heading", { name: "The law behind this case" }).waitFor();
  await guest.getByRole("link", { name: "Read published source ↗" }).first().waitFor();
  await guest.getByRole("button", { name: "Watch a guided tour" }).click();
  await guest.getByRole("button", { name: "Pause" }).click();
  const pausedAt = await guest.locator(".demo-progress").getAttribute("aria-valuenow");
  await guest.waitForTimeout(1900);
  assert.equal(await guest.locator(".demo-progress").getAttribute("aria-valuenow"), pausedAt);
  await guest.getByRole("button", { name: "Next →" }).click();
  await guest.getByRole("button", { name: "Pause" }).click();
  await guest.screenshot({ path: "artifacts/browser/public-demo-desktop.png", fullPage: true });
  await guest.locator('a[href="#/demo/sell"]').click();
  await guest.getByRole("heading", { name: "Land sale", exact: true }).first().waitFor();
  await guest.locator(".demo-aside button").nth(7).click();
  await guest.getByRole("button", { name: "Pause" }).click();
  assert.match(await guest.locator(".demo-message").innerText(), /SIMULATED · NOT SENT/);
  await guest.locator(".demo-aside button").nth(10).click();
  await guest.getByRole("button", { name: "Pause" }).click();
  assert.match(await guest.locator(".demo-phone").innerText(), /disagree with this sale/);
  await guest.getByRole("button", { name: "Try the case yourself" }).click();
  await guest.locator(".demo-lab-records button").first().click();
  await guest.locator(".demo-lab-records button").nth(1).click();
  await guest.getByRole("button", { name: "Flag for source review" }).click();
  await guest.locator(".demo-lab-persons button").nth(1).click();
  await guest.getByRole("button", { name: "SMS" }).click();
  await guest.getByRole("button", { name: "WhatsApp" }).click();
  await guest.getByRole("button", { name: "Start simulated call →" }).click();
  await guest.locator(".demo-lab-keypad button").nth(1).click();
  await guest.getByRole("button", { name: "Use example reply" }).click();
  await guest.getByRole("button", { name: "Read back and save simulated response →" }).click();
  await guest.getByRole("button", { name: /Hold sale for human review/ }).click();
  await guest.getByRole("heading", { name: "Hold sale for human review" }).waitFor();
  await guest.locator('a[href="#/demo/borrow"]').click();
  await guest.getByRole("heading", { name: "Land-backed borrowing", exact: true }).first().waitFor();
  const slider = guest.locator("#demo-comparables");
  await slider.fill("0");
  assert.match(await guest.locator(".demo-upgrades article").first().innerText(), /0\.0%/);
  await slider.fill("5");
  assert.match(await guest.locator(".demo-upgrades article").first().innerText(), /50\.0%/);
  assert.match(await guest.locator(".demo-lab-records").innerText(), /Classification to confirm/);
  await guest.locator(".demo-lab-records button").first().click();
  await guest.locator(".demo-lab-records button").nth(1).click();
  await guest.getByRole("button", { name: "Flag for source review" }).click();
  await guest.locator(".demo-lab-persons button").first().click();
  await guest.getByRole("button", { name: "SMS" }).click();
  await guest.getByRole("button", { name: "WhatsApp" }).click();
  await guest.getByRole("button", { name: "Start simulated call →" }).click();
  await guest.locator(".demo-lab-keypad button").first().click();
  await guest.getByRole("button", { name: "Use example reply" }).click();
  await guest.getByRole("button", { name: "Read back and save simulated response →" }).click();
  await guest.getByRole("button", { name: /Prepare packet for lender review/ }).click();
  await guest.getByRole("heading", { name: "Prepare packet for lender review" }).waitFor();
  const languages = ["kn", "en", "ta", "te", "mr"];
  const clips = languages.flatMap(language => readdirSync("frontend/public/audio/demo-call/" + language)
    .filter(file => file.endsWith(".mp3")).map(file => "/audio/demo-call/" + language + "/" + file));
  assert(languages.every(language => clips.includes("/audio/demo-call/" + language + "/call_OPENING_SAFETY_DPDP.mp3")));
  const decoded = await guest.evaluate(async paths => {
    const audio = new OfflineAudioContext(1, 1, 44100);
    const failed: string[] = [];
    for (let offset = 0; offset < paths.length; offset += 8) {
      await Promise.all(paths.slice(offset, offset + 8).map(async path => {
        try {
          const response = await fetch(path);
          if (!response.ok) throw new Error("Audio request failed");
          const clip = await audio.decodeAudioData(await response.arrayBuffer());
          if (clip.duration <= 0) failed.push(path);
        } catch { failed.push(path); }
      }));
    }
    return failed;
  }, clips);
  assert.deepEqual(decoded, [], "bundled audio files must decode from the web server");
  console.log("PASS decoded " + clips.length + " bundled audio clips across five languages");
  assert.deepEqual(guestErrors, []);
  assert.deepEqual(guestPosts, [], "public walkthrough must not mutate or call external services");
  await guest.close();
  const guestMobile = await browser.newPage({ viewport: { width: 390, height: 850 } });
  await guestMobile.addInitScript(() => localStorage.setItem("lang", "en"));
  await guestMobile.goto(origin + "/#/demo/inherit", { waitUntil: "networkidle" });
  const demoOverflow = await guestMobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(demoOverflow <= 1, "public demo mobile overflow: " + demoOverflow);
  await guestMobile.screenshot({ path: "artifacts/browser/public-demo-mobile.png", fullPage: true });
  await guestMobile.getByRole("button", { name: "ಕನ್ನಡ" }).click();
  await guestMobile.getByRole("heading", { name: "ಈ ಪ್ರಕರಣವನ್ನು ನೀವು ನಿರ್ವಹಿಸುತ್ತಿದ್ದೀರಿ" }).waitFor();
  const kannadaOverflow = await guestMobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(kannadaOverflow <= 1, "public demo Kannada mobile overflow: " + kannadaOverflow);
  await guestMobile.screenshot({ path: "artifacts/browser/public-demo-kannada-mobile.png", fullPage: true });
  await guestMobile.close();
  console.log("PASS workspace pages render without horizontal overflow or page errors at desktop and mobile widths");
  console.log("PASS public guest demo: case switching, law links, simulated channels and no POST requests");
} finally { await browser?.close(); await desk.close(); }
