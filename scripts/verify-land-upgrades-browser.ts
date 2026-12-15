import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { chromium } from "playwright-core";
import { createDesk } from "../apps/desk-web/server.js";
import { loadConfig } from "../apps/api/config.js";
import { MemoryStore } from "../packages/firebase/store.js";
import { casePath, orgPath } from "../apps/api/core.js";
import type { CaseRecord } from "../packages/contracts/model.js";
import { fixturePack } from "../packs/karnataka.js";

const org = "lira-demo", uid = "demo-central", token = "private-voice-synthetic-token-aaaaaaaaaaaaaaaa";
const acousticClips = process.env.LIRA_TEST_VOICE_ACOUSTIC_DIR;
const realMicrophone = process.argv.includes("--microphone") || Boolean(acousticClips);
const speechFixtures = process.argv.includes("--speech-fixtures") || Boolean(acousticClips);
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
  browser = await chromium.launch({ headless: !realMicrophone, executablePath: ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", chromium.executablePath()].find(existsSync) });
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ token, uid, org }) => {
    sessionStorage.setItem("session", JSON.stringify({ token, uid, org, role: "CENTRAL_REVIEWER" }));
    localStorage.setItem("lang", "en");
  }, { token, uid, org });
  if (realMicrophone || speechFixtures) {
    if (acousticClips) await page.context().grantPermissions(["microphone"], { origin });
    const fixtureModel = process.env.LIRA_TEST_VOICE_MODEL_DIR;
    const modelFiles = new Map<string, Promise<Buffer>>();
    if (fixtureModel) await page.context().route(
      /^https:\/\/huggingface\.co\/(?:onnx-community\/whisper-base\/resolve\/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c\/(?:onnx\/)?[\w.-]+\.(?:onnx|json)|ippocode\/indic-asr-onnx\/resolve\/1f6243ec6dffc4de2db84fe1446576d1ff52c252\/models\/whisper-tiny-(?:kn|te)\/(?:encoder\.int8\.onnx|decoder\.int8\.onnx|tokens\.txt))$/,
      async route => {
        const url = new URL(route.request().url());
        const relative = url.pathname.split("/").slice(5).join("/");
        const indic = relative.match(/^models\/whisper-tiny-(kn|te)\/(.+)$/);
        const path = indic
          ? resolve(fixtureModel, "../voice-indic-" + indic[1], indic[2] === "tokens.txt" ? indic[2] : "onnx/" + indic[2])
          : resolve(fixtureModel, relative);
        if (!existsSync(path)) { await route.continue(); return; }
        const headers = { "access-control-allow-origin": origin, "content-type": relative.endsWith(".json") ? "application/json" : "application/octet-stream" };
        if (route.request().method() === "HEAD") { await route.fulfill({ headers }); return; }
        const range = route.request().headers()["range"]?.match(/^bytes=(\d+)-(\d+)$/);
        if (!range) { await route.fulfill({ path, headers }); return; }
        if (!modelFiles.has(path)) modelFiles.set(path, readFile(path));
        const data = await modelFiles.get(path)!;
        const start = Number(range[1]), end = Number(range[2]);
        await route.fulfill({ status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${data.length}` }, body: data.subarray(start, end + 1) });
      },
    );
    const networkWrites: string[] = [];
    page.on("request", request => { if (!["GET", "HEAD"].includes(request.method())) networkWrites.push(request.method()); });
    page.on("requestfailed", request => console.warn("Voice test request failed", new URL(request.url()).hostname, request.failure()?.errorText));
    page.on("console", message => { if (message.text().startsWith("Local speech engine failed")) console.warn(message.text()); });
    if (speechFixtures && !acousticClips) await page.addInitScript(`
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
        const audio = new AudioContext();
        const lang = document.querySelector("select").value;
        const response = await fetch("/audio/demo-call/" + lang + "/call_ITEM_ANYONE_MISSING.mp3");
        const source = audio.createBufferSource();
        source.buffer = await audio.decodeAudioData(await response.arrayBuffer());
        const target = audio.createMediaStreamDestination();
        source.connect(target);
        source.onended = () => {
          document.documentElement.dataset.speechFixtureEnded = lang;
          void audio.close();
        };
        await audio.resume();
        source.start(audio.currentTime + 0.35);
        return target.stream;
      }});
    `);
    await page.goto(origin + "/#/case/" + created.id + "/assist");
    const voice = page.getByRole("heading", { name: "Private voice review" }).locator("..");
    await voice.getByLabel("The speaker agrees", { exact: false }).check();
    await voice.getByRole("button", { name: "Load on-device speech model" }).click();
    console.log("MICROPHONE MODEL LOADING " + origin);
    await voice.getByRole("button", { name: "Start private transcription" }).waitFor({ timeout: 600_000 }).catch(async error => {
      throw new Error(await voice.getByRole("status").allTextContents().then(status => status.join(" ")), { cause: error });
    });
    console.log("MICROPHONE READY " + origin);
    const scriptByLanguage = {
      en: /sister|family/i, kn: /ಕುಟುಂಬ|ಪಟ್ಟಿ|ತಂಗಿ/u, ta: /குடும்ப|பட்டிய|சகோதரி/u,
      te: /కుటుంబ|జాబితా|సోదరి/u, mr: /कुटुंब|यादी|बहिण|kutumbh?|yadi|bahin/i,
    };
    if (speechFixtures) {
      const unexpected: string[] = [];
      for (const [language, expected] of Object.entries(scriptByLanguage)) {
        await voice.getByLabel("Speech language").selectOption(language);
        await voice.getByLabel("The speaker agrees", { exact: false }).check();
        const loadModel = voice.getByRole("button", { name: "Load on-device speech model" });
        if (await loadModel.isVisible()) await loadModel.click();
        await voice.getByRole("button", { name: "Start private transcription" }).click({ timeout: 180_000 });
        if (acousticClips) {
          await voice.getByText("Listening on this device", { exact: false }).waitFor();
          await promisify(execFile)("powershell.exe", ["-NoProfile", "-Command",
            "(New-Object System.Media.SoundPlayer $env:LIRA_TEST_VOICE_CLIP).PlaySync()"], {
            env: { ...process.env, LIRA_TEST_VOICE_CLIP: resolve(acousticClips, language + ".wav") },
            timeout: 16_000, windowsHide: true,
          });
        } else {
          await page.locator(`html[data-speech-fixture-ended="${language}"]`).waitFor({ state: "attached", timeout: 30_000 });
        }
        await page.context().setOffline(true);
        await voice.getByRole("button", { name: "Finish and transcribe" }).click();
        await voice.getByRole("status").filter({ hasText: /Speech model ready|No speech was transcribed|could not/ }).first().waitFor({ timeout: 120_000 });
        const transcript = await voice.getByLabel("Transcript for local review").inputValue();
        if (expected.test(transcript)) console.log("PASS local transcription with network disabled " + language + (acousticClips ? " (physical microphone playback)" : ""));
        else {
          unexpected.push(language);
          console.log("Unexpected bundled sample transcription " + language + (acousticClips ? "" : " " + JSON.stringify(transcript)));
        }
        await page.context().setOffline(false);
      }
      assert.deepEqual(networkWrites, []);
      assert.deepEqual(unexpected, [], "Bundled samples without the expected language");
    } else {
      const verified = new Set<string>();
      const listened = new Set<string>();
      const clock = Date.now() + 480_000;
      while (verified.size < 5 && Date.now() < clock && !page.isClosed()) {
        const result = await voice.evaluate(element => ({
          language: element.querySelector("select")?.value ?? "",
          transcript: element.querySelector("textarea")?.value ?? "",
          ready: element.textContent?.includes("Speech model ready.") ?? false,
          listening: element.textContent?.includes("Listening on this device") ?? false,
        }));
        const expected = scriptByLanguage[result.language as keyof typeof scriptByLanguage];
        if (result.listening) listened.add(result.language);
        if (listened.has(result.language) && result.ready && result.transcript && expected?.test(result.transcript) && !verified.has(result.language)) {
          verified.add(result.language);
          console.log("MICROPHONE TRANSCRIPT SCRIPT PASS " + result.language);
        }
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      assert.deepEqual(networkWrites, []);
      assert.equal(verified.size, 5, "Missing microphone transcript script checks. Passed: " + [...verified].join(", "));
      console.log("PASS physical microphone and local transcript checks for five languages. Verify word accuracy with the speaker.");
    }
  } else {
    await page.addInitScript(`
      const NativeWorker = window.Worker;
      window.Worker = class extends EventTarget {
        constructor(url) {
          super();
          if (!String(url).includes("private-voice-worker")) return new NativeWorker(url);
        }
        postMessage(data) {
          if (data.kind !== "prepare") throw new Error("Expected model preparation only");
          setTimeout(() => this.onmessage?.({ data: { kind: "ready" } }), 5);
        }
        terminate() {}
      };
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => { throw new DOMException("Test permission denied", "NotAllowedError"); } });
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
    const load = page.getByRole("button", { name: "Load on-device speech model" });
    const start = page.getByRole("button", { name: "Start private transcription" });
    assert.equal(await load.isDisabled(), true);
    await page.getByLabel("Speech language").selectOption("en");
    await page.getByLabel("The speaker agrees", { exact: false }).check();
    await load.click();
    await start.click();
    await page.getByText("The microphone could not be used.", { exact: false }).waitFor();
    await page.getByLabel("Transcript for local review").fill("A sister may be missing.");
    await page.getByText("Family relationship mentioned.", { exact: false }).waitFor();
    await page.getByRole("button", { name: "Stop and clear" }).click();
    assert.equal(await page.getByLabel("Transcript for local review").inputValue(), "");
    assert.deepEqual(await page.getByLabel("Speech language").locator("option").evaluateAll(options => options.map(option => (option as HTMLOptionElement).value)), ["kn", "en", "ta", "te", "mr"]);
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
  }
} finally { await browser?.close(); await desk.close(); }
