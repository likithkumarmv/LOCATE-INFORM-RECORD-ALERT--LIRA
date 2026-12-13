/** Rings one phone to check the Twilio settings (docs/TWILIO.md). No public address needed, so no keys are collected. */
const { LIRA_TWILIO_ACCOUNT_SID: sid, LIRA_TWILIO_AUTH_TOKEN: token, LIRA_TWILIO_FROM: from } = process.env;
const digits = (process.argv[2] ?? "").replace(/^\+?91(?=\d{10}$)/, "");
if (!sid || !token || !from) throw new Error("Fill in LIRA_TWILIO_ACCOUNT_SID, LIRA_TWILIO_AUTH_TOKEN and LIRA_TWILIO_FROM in .env");
if (!/^[6-9]\d{9}$/.test(digits)) throw new Error("Give your verified 10-digit mobile number");
const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(sid) + "/Calls.json", {
  method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
  headers: { authorization: "Basic " + Buffer.from(sid + ":" + token).toString("base64") },
  // A trial account may only use Twilio's own templates.
  body: new URLSearchParams({ To: "+91" + digits, From: from, Url: "https://webhooks.twilio.com/v1/Voice/Template/voice_speech_recognition" }) });
const result = await response.json();
console.log(response.ok ? "Calling now." : "Twilio refused: error " + result.code + ". " + result.message);
process.exitCode = response.ok ? 0 : 1;
