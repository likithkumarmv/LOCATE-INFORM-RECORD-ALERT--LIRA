// Read-only status check for the latest authorized demo call.
import { writeFileSync } from "node:fs";
const env = process.env, allowed = (env.LIRA_TWILIO_ALLOWED_NUMBERS ?? "").split(",").filter(Boolean);
if (allowed.length !== 1) throw new Error("One demo recipient required");
const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + env.LIRA_TWILIO_ACCOUNT_SID + "/Calls.json?PageSize=10", {
  headers: { authorization: "Basic " + Buffer.from(env.LIRA_TWILIO_ACCOUNT_SID + ":" + env.LIRA_TWILIO_AUTH_TOKEN).toString("base64") }, redirect: "error", signal: AbortSignal.timeout(15000) });
const body = await response.json();
const call = (body.calls ?? []).find(call => call.to === allowed[0] && Date.now() - Date.parse(call.date_created) < 15 * 60000);
const result = { httpStatus: response.status, recentCallFound: Boolean(call), status: call?.status ?? null, createdAt: call?.date_created ?? null, durationSeconds: Number(call?.duration ?? 0),
  note: "Provider call outcome only. No LiRA heir interview or consent was verified by this sample." };
writeFileSync("artifacts/live-call-status.json", JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
