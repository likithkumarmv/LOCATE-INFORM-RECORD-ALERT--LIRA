// Explicit one-message connectivity test. Uses private settings and never prints credentials or phone numbers.
import { writeFileSync } from "node:fs";
if (!process.argv.includes("--send")) throw new Error("Use --send only when a live SMS test is authorized");
const env = process.env;
const numbers = (env.LIRA_TWILIO_ALLOWED_NUMBERS ?? "").split(",").map(value => value.trim()).filter(Boolean);
if (numbers.length !== 1 || !/^\+91[6-9]\d{9}$/.test(numbers[0])) throw new Error("This test requires exactly one verified demo recipient");
const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + env.LIRA_TWILIO_ACCOUNT_SID + "/Messages.json", {
  method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
  headers: { authorization: "Basic " + Buffer.from(env.LIRA_TWILIO_ACCOUNT_SID + ":" + env.LIRA_TWILIO_AUTH_TOKEN).toString("base64") },
  body: new URLSearchParams({ To: numbers[0], From: env.LIRA_TWILIO_FROM, Body: process.argv.includes("--trial-template") ? "sms_appointment_reminders" : "LiRA demo connectivity test. No land record is changed." }) });
const body = await response.json();
const result = { httpStatus: response.status, accepted: response.ok, providerCode: body.code ?? null, providerStatus: body.status ?? null,
  error: body.message ? String(body.message).replace(/\+?\d{8,15}/g, "[redacted-number]").replace(/\b(?:AC|SM|SK)[a-fA-F0-9]{32}\b/g, "[redacted-id]") : null,
  note: "A successful API response indicates acceptance, not delivered status. No automatic retries." };
writeFileSync("artifacts/live-sms-result.json", JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
process.exitCode = response.ok ? 0 : 1;
