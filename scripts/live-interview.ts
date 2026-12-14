/** One explicitly requested interview against a synthetic case. Never adds contact data or schedules further calls. */
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { deleteApp } from "firebase-admin/app";
import { firebaseServices } from "../packages/firebase/admin.js";
import { loadConfig } from "../apps/api/config.js";
import { TwilioTelephony } from "../apps/api/adapters/telephony/twilio.js";
import { casePath } from "../apps/api/core.js";
import type { CaseRecord, ContactAttempt, Person } from "../packages/contracts/model.js";
const config = loadConfig();
if (config.mode !== "HOSTED_FIXTURE" || !config.twilio || config.twilio.allowed.length !== 1) throw new Error("Requires configured fixture demo with one recipient");
const services = firebaseServices(config.projectId, false);
const id = "live-test-" + randomUUID(), personId = "synthetic-heir", attemptId = randomUUID(), token = randomUUID().replaceAll("-", "");
const now = new Date().toISOString(), org = "lira-demo", base = casePath(org, id);
const record: CaseRecord = { id, assigned: [], version: 1, revision: 1, stage: "HEIR_DISCOVERY", createdAt: now, updatedAt: now, legalHold: false,
  material: { input: { goal: "inherit", locale: "en", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "synthetic-live-test" }, packVersion: null, sources: [], facts: [], comparables: [], valuationId: null } };
const person: Person = { id: personId, displayToken: "H1", relationToDeceased: { kin: "CHILD", label: "synthetic child", claim: "REPORTED_CLAIM", evidence: [] }, sexReported: "UNKNOWN",
  alive: { state: "ALIVE" }, minor: false, guardianConflict: false, isApplicant: true, protected: false, language: "en", channelPlan: "LIVE_CALL_FIRST", contactStatus: "IN_PROGRESS", identityTier: "NONE", dnc: false, flags: [], ownPhone: true, elderly: false, version: 1 };
const attempt: ContactAttempt = { id: attemptId, personId, channel: "PUSH_CALL", preConsent: true, scheduledAt: now, startedAt: now, outcome: "QUEUED", costPaise: 0, script: { step: "OPENING", answers: {} } };
const auth = "Basic " + Buffer.from(config.twilio.accountSid + ":" + config.twilio.authToken).toString("base64");
try {
  await services.store.transaction(async tx => {
    tx.create(base, record); tx.create(base + "/persons/" + personId, person); tx.create(base + "/attempts/" + attemptId, attempt);
    tx.create("attemptTokens/" + token, { id: token, org, caseId: id, personId, attemptId });
  });
  const phone = new TwilioTelephony(config.webhookToken, { ...config.twilio, sarvamKey: undefined });
  const result = await phone.startCall({ attemptToken: token, to: config.twilio.allowed[0]!, scriptVersion: "synthetic-live-interview", language: "en" });
  const live = phone.live[0]!;
  if (live.executionId) await services.store.transaction(async tx => {
    tx.put("trialInterviewAuthorizations/" + token, { callSid: live.executionId, synthetic: true, expiresAt: new Date(Date.now() + 10 * 60000).toISOString() });
  });
  console.log(JSON.stringify({ accepted: live.status === "unknown" ? null : Boolean(live.executionId), status: live.status, synthetic: true }));
  if (!live.executionId) {
    writeFileSync("artifacts/live-interview-result.json", JSON.stringify({ synthetic: true, accepted: live.status === "unknown" ? null : false,
      providerStatus: live.status, completedInterview: false, note: "Provider acceptance could not be confirmed. Check provider logs before another call." }, null, 2));
    throw new Error("Provider acceptance could not be confirmed. No automatic retry.");
  }
  let status = live.status;
  for (let check = 0; check < 30; check++) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + config.twilio.accountSid + "/Calls/" + encodeURIComponent(result.providerRef) + ".json", { headers: { authorization: auth }, signal: AbortSignal.timeout(15000) });
    const body = await response.json() as { status?: string };
    status = body.status ?? status;
    const current = await services.store.get<ContactAttempt>(base + "/attempts/" + attemptId);
    console.log(JSON.stringify({ providerStatus: status, interviewStep: current?.script?.step, outcome: current?.outcome }));
    if (["completed", "failed", "busy", "no-answer", "canceled"].includes(status)) break;
  }
  const current = await services.store.get<ContactAttempt>(base + "/attempts/" + attemptId);
  const statements = await services.store.list(base + "/statements", { limit: 10 });
  const report = { synthetic: true, providerStatus: status, interviewStep: current?.script?.step, outcome: current?.outcome, statementCount: statements.length,
    note: "Synthetic test only. No identity, title or real-family consent is established." };
  writeFileSync("artifacts/live-interview-result.json", JSON.stringify(report, null, 2)); console.log(JSON.stringify(report));
} finally {
  await services.store.transaction(async tx => { tx.remove("trialInterviewAuthorizations/" + token); });
  await deleteApp(services.app);
}
