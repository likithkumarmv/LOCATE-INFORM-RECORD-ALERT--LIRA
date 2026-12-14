// Read the most recent message to the sole allowed demo recipient. No new messages are sent.
import { writeFileSync } from "node:fs";
const env = process.env;
const allowed = (env.LIRA_TWILIO_ALLOWED_NUMBERS ?? "").split(",").filter(Boolean);
if (allowed.length !== 1) throw new Error("Requires one demo recipient");
const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + env.LIRA_TWILIO_ACCOUNT_SID + "/Messages.json?PageSize=10", {
  headers: { authorization: "Basic " + Buffer.from(env.LIRA_TWILIO_ACCOUNT_SID + ":" + env.LIRA_TWILIO_AUTH_TOKEN).toString("base64") }, redirect: "error", signal: AbortSignal.timeout(15000) });
const body = await response.json();
const message = (body.messages ?? []).find(message => message.to === allowed[0] && Date.now() - Date.parse(message.date_created) < 15 * 60000);
const result = { httpStatus: response.status, recentMessageFound: Boolean(message), status: message?.status ?? null, providerErrorCode: message?.error_code ?? body.code ?? null,
  accepted: Boolean(message?.sid), delivered: message?.status === "delivered" };
writeFileSync("artifacts/live-sms-delivery.json", JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
