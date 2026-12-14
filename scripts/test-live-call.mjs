// Explicit one-call connectivity test using Twilio's own keypad sample. Does not record heir answers in LiRA.
import { writeFileSync } from "node:fs";
if (!process.argv.includes("--send")) throw new Error("Use --send only when the recipient authorized a live test call");
const env = process.env, allowed = (env.LIRA_TWILIO_ALLOWED_NUMBERS ?? "").split(",").filter(Boolean);
if (allowed.length !== 1) throw new Error("Exactly one demo recipient is required");
const auth = "Basic " + Buffer.from(env.LIRA_TWILIO_ACCOUNT_SID + ":" + env.LIRA_TWILIO_AUTH_TOKEN).toString("base64");
const root = "https://api.twilio.com/2010-04-01/Accounts/" + env.LIRA_TWILIO_ACCOUNT_SID + "/Calls";
const response = await fetch(root + ".json", { method: "POST", redirect: "error", signal: AbortSignal.timeout(15000), headers: { authorization: auth },
  body: new URLSearchParams({ To: allowed[0], From: env.LIRA_TWILIO_FROM, Url: "https://webhooks.twilio.com/v1/Voice/Template/voice_keyboard_input" }) });
const body = await response.json();
let status = body.status ?? null;
if (response.ok && body.sid) {
  await new Promise(resolve => setTimeout(resolve, 10000));
  const result = await fetch(root + "/" + body.sid + ".json", { headers: { authorization: auth }, redirect: "error", signal: AbortSignal.timeout(15000) });
  const current = await result.json(); status = current.status ?? status;
}
const result = { accepted: response.ok, httpStatus: response.status, status, providerErrorCode: body.code ?? null,
  error: body.message ? String(body.message).replace(/\+?\d{8,15}/g, "[redacted-number]").replace(/\bAC[a-fA-F0-9]{32}\b/g, "[redacted-id]") : null,
  note: "Connectivity sample only. No heir statement, identity or consent was created." };
writeFileSync("artifacts/live-call-result.json", JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
process.exitCode = response.ok ? 0 : 1;
