// Read-only provider diagnostics. Secrets and phone numbers are never printed.
import { writeFileSync } from "node:fs";
const env = process.env;
const auth = "Basic " + Buffer.from(env.LIRA_TWILIO_ACCOUNT_SID + ":" + env.LIRA_TWILIO_AUTH_TOKEN).toString("base64");
const read = async url => {
  try {
    const response = await fetch(url, { headers: { authorization: auth }, redirect: "error", signal: AbortSignal.timeout(15000) });
    const body = await response.json();
    return { status: response.status, body };
  } catch { return { status: 0, body: {} }; }
};
const account = await read("https://api.twilio.com/2010-04-01/Accounts/" + env.LIRA_TWILIO_ACCOUNT_SID + ".json");
const result = { accountHttpStatus: account.status, accountType: account.body.type ?? null, accountStatus: account.body.status ?? null,
  providerErrorCode: account.body.code ?? null };
if (account.status === 200) {
  const numbers = await read("https://api.twilio.com/2010-04-01/Accounts/" + env.LIRA_TWILIO_ACCOUNT_SID + "/IncomingPhoneNumbers.json");
  result.numbersHttpStatus = numbers.status;
  result.numbersErrorCode = numbers.body.code ?? null;
  result.ownedNumberCount = numbers.body.incoming_phone_numbers?.length ?? null;
  result.senderConfiguredAndOwned = (numbers.body.incoming_phone_numbers ?? []).some(number => number.phone_number === env.LIRA_TWILIO_FROM);
  result.senderCapabilities = (numbers.body.incoming_phone_numbers ?? []).find(number => number.phone_number === env.LIRA_TWILIO_FROM)?.capabilities ?? null;
  const templates = await read("https://content.twilio.com/v1/Content?PageSize=50");
  result.templatesHttpStatus = templates.status;
  result.templatesErrorCode = templates.body.code ?? null;
  result.contentTemplates = (templates.body.contents ?? []).map(content => ({ sid: content.sid, name: content.friendly_name, language: content.language }));
}
result.callbackConfigured = Boolean(env.LIRA_PUBLIC_URL);
result.renderTokenConfigured = Boolean(env.RENDER_API_KEY);
writeFileSync("artifacts/live-contact-diagnostics.json", JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
