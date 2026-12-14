import assert from "node:assert/strict";
import { test } from "node:test";
import { automaticProcessor } from "../apps/desk-web/automatic.js";
import { TwilioTelephony } from "../apps/api/adapters/telephony/twilio.js";
import { trialInterviewAllowed } from "../apps/desk-web/trialInterview.js";
test("automatic processing runs without a desk request and retries failures", async () => {
  let calls = 0, failures = 0;
  let finish!: () => void;
  const done = new Promise<void>(resolve => { finish = resolve; });
  const processor = automaticProcessor(async () => { calls++; if (calls === 1) throw new Error("transient"); finish(); }, () => failures++, 10);
  const timeout = setTimeout(() => finish(), 1000);
  try { await done; assert(calls >= 2); assert.equal(failures, 1); }
  finally { clearTimeout(timeout); processor.stop(); }
});
test("automatic passes never overlap and cannot restart after shutdown", async () => {
  let calls = 0;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const processor = automaticProcessor(async () => { calls++; await pending; }, () => assert.fail("unexpected failure"));
  const first = processor.tick(); await processor.tick(); assert.equal(calls, 1);
  processor.stop(); release(); await first; await processor.tick(); assert.equal(calls, 1);
});
test("unsigned trial exception requires enrolled fixture call, recipient, expiry and secret capability", () => {
  const input = { signature: "", mode: "HOSTED_FIXTURE", step: "voice", token: "x".repeat(32), callSid: "CA" + "1".repeat(32), accountSid: "account",
    expectedAccountSid: "account", allowed: ["+919845000001"], to: "+919845000001", now: "2026-12-13T16:00:00Z",
    test: { synthetic: true, callSid: "CA" + "1".repeat(32), expiresAt: "2026-12-13T16:05:00Z" } };
  assert.equal(trialInterviewAllowed(input), true);
  for (const override of [{ test: undefined }, { signature: "forged" }, { mode: "AUTHORIZED_DESK" }, { step: "status" }, { token: "short" }, { to: "+919845000002" }, { callSid: "CA" + "2".repeat(32) }, { now: "2026-12-13T16:06:00Z" }])
    assert.equal(trialInterviewAllowed({ ...input, ...override }), false);
});
test("hosted Twilio calls enroll only accepted provider call IDs", async () => {
  const settings = { accountSid: "AC" + "0".repeat(32), authToken: "synthetic-secret", from: "+15005550006",
    allowed: ["+919845000001"], publicUrl: "https://example.test" };
  const enrolled: string[] = [];
  const provider = (async () => new Response(JSON.stringify({ sid: "CA" + "1".repeat(32) }), { status: 201 })) as typeof fetch;
  const phone = new TwilioTelephony("token", settings, provider, async (token, sid) => { enrolled.push(token + ":" + sid); });
  await phone.startCall({ attemptToken: "x".repeat(32), to: settings.allowed[0]!, scriptVersion: "synthetic" });
  assert.deepEqual(enrolled, ["x".repeat(32) + ":CA" + "1".repeat(32)]);
  await phone.startCall({ attemptToken: "y".repeat(32), to: "+919845000002", scriptVersion: "synthetic" });
  assert.equal(enrolled.length, 1);
});
test("SMS uses configured content, blocks unlisted recipients and preserves uncertain sends", async () => {
  const number = "+919845000001";
  const settings = { accountSid: "AC" + "0".repeat(32), authToken: "synthetic-secret", from: "+15005550006", allowed: [number], publicUrl: "https://example.test",
    smsTemplates: { HEADSUP_KN: { contentSid: "HX" + "0".repeat(32), variables: { "1": "village" } } } };
  let requests = 0;
  const provider = (async (url, init) => {
    requests++; assert(String(url).endsWith("/Messages.json"));
    const form = init!.body as URLSearchParams;
    assert.equal(form.get("To"), number); assert.equal(form.get("ContentSid"), settings.smsTemplates.HEADSUP_KN.contentSid);
    assert.equal(form.get("ContentVariables"), JSON.stringify({ "1": "DEMO" }));
    assert.match(form.get("StatusCallback")!, /\/desk\/twilio\/sms\?attempt=/);
    return new Response(JSON.stringify({ sid: "SM-test" }), { status: 201 });
  }) as typeof fetch;
  const phone = new TwilioTelephony("token", settings, provider);
  const input = { to: number, templateId: "HEADSUP_KN", vars: { village: "DEMO" }, attemptToken: "synthetic-attempt" };
  assert.deepEqual(await phone.sendSms(input), { providerRef: "SM-test" });
  assert.deepEqual(await phone.sendSms({ ...input, to: "+919845000002" }), { providerRef: "not-allowed" });
  assert.equal(requests, 1); assert.equal(phone.canSendSms("RECEIPT_KN"), false);
  const uncertain = new TwilioTelephony("token", settings, (async () => { throw new Error("timeout"); }) as typeof fetch);
  assert.deepEqual(await uncertain.sendSms(input), { providerRef: "unknown" });
});
