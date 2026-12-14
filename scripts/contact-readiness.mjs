// Configuration names and presence only. Never print tokens, account IDs or recipient lists.
const env = process.env;
const present = name => Boolean(env[name]?.trim());
const required = ["LIRA_TWILIO_ACCOUNT_SID", "LIRA_TWILIO_AUTH_TOKEN", "LIRA_TWILIO_FROM", "LIRA_TWILIO_ALLOWED_NUMBERS", "LIRA_PUBLIC_URL"];
let templates = [];
let templateMapValid = true;
try { templates = Object.keys(JSON.parse(env.LIRA_TWILIO_SMS_TEMPLATES_JSON || "{}")); } catch { templateMapValid = false; }
console.log(JSON.stringify({ missingCallSettings: required.filter(name => !present(name)),
  publicCallbackUrlConfigured: present("LIRA_PUBLIC_URL"), configuredSmsTemplates: templates, templateMapValid,
  smsEnabled: env.LIRA_TWILIO_SMS_APPROVED === "true", mode: env.LIRA_MODE || "EMULATOR",
  note: "Configuration check only. No provider request was sent and delivery has not been verified." }, null, 2));
