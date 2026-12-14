import { existsSync, readFileSync } from "node:fs";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { callLanguage, callScript, clips, familyLine, type CallLanguage, type FamilyCounts, type Lines } from "./callScript.js";
import { FakeTelephony } from "./fake.js";
import type { LiveCall } from "./bolna.js";

/** Real voice calls through Twilio, only to numbers listed by the owner of the deployment (docs/TWILIO.md). */
export interface TwilioSmsTemplate { contentSid: string; variables?: Record<string, string> }
export interface TwilioSettings { accountSid: string; authToken: string; from: string; allowed: string[]; publicUrl: string; smsTemplates?: Record<string, TwilioSmsTemplate>; sarvamKey?: string }
export interface TwilioCall extends LiveCall { language?: CallLanguage; prompt?: string; answers: { missing?: string; wrong?: string }; family?: FamilyCounts; reported?: boolean }

export class TwilioTelephony extends FakeTelephony {
  readonly sendsSms: boolean;
  readonly live: TwilioCall[] = [];
  /** Sarvam recordings of the fixed script, by clip id. No case data is ever in them. */
  private readonly recordings = new Map<string, Buffer>();
  constructor(webhookToken: string, private readonly settings: TwilioSettings, private readonly request: typeof fetch = fetch,
    private readonly authorizeTrialCall?: (attemptToken: string, callSid: string) => Promise<void>) {
    super(webhookToken);
    this.sendsSms = Boolean(settings.smsTemplates && Object.keys(settings.smsTemplates).length);
  }

  /** A call that cannot be placed is recorded as such; nothing is ever pretended. SMS is not sent by this adapter. */
  override async startCall(input: { attemptToken: string; to: string; scriptVersion: string; language?: string }) {
    const { accountSid, authToken, from, allowed, publicUrl } = this.settings;
    let executionId = "", status = "not-allowed";
    const language = callLanguage(input.language);
    if (allowed.includes(input.to)) {
      // A timeout or server error can occur after the provider accepted the call.
      status = "unknown";
      // Record before dialling, so no webhook waits on Sarvam.
      if (language) await this.record(language);
      const hook = (path: string) => publicUrl + "/desk/twilio/" + path + "?call=" + encodeURIComponent(input.attemptToken);
      try {
        const response = await this.request("https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Calls.json", {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
          headers: { authorization: "Basic " + Buffer.from(accountSid + ":" + authToken).toString("base64") },
          body: new URLSearchParams({ To: input.to, From: from, Url: hook("voice"), StatusCallback: hook("status") }) });
        const body = await response.json() as { sid?: string; code?: number };
        if (response.ok && body.sid) {
          executionId = body.sid; status = "queued";
          if (this.authorizeTrialCall) await this.authorizeTrialCall(input.attemptToken, body.sid).catch(() => {
            console.error("Could not enroll the synthetic trial call; a signed webhook is still required");
          });
        }
        // The error code only: Twilio's message can repeat the number.
        else {
          if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) status = "failed";
          console.error("Twilio could not confirm a call (error " + Number(body.code ?? response.status) + ")");
        }
      } catch { console.error("Twilio could not be reached"); }
    }
    this.live.push({ attemptToken: input.attemptToken, executionId, to: input.to, status, answers: {}, ...(language ? { language } : {}) });
    return { providerRef: executionId || status };
  }

  /** The code is read twice, digit by digit, from instructions sent with the call, so no public address is needed. */
  async speakCode(to: string, code: string) {
    const { accountSid, authToken, from, allowed } = this.settings;
    if (!allowed.includes(to)) return;
    const digits = [...code].join(", ");
    const speech = "<Response><Say voice=\"Google.kn-IN-Standard-A\" language=\"kn-IN\">ಲಿರಾ. ನಿಮ್ಮ ಸಂಕೇತ: " + digits + ". " + digits + "</Say><Say voice=\"Google.en-IN-Standard-A\" language=\"en-IN\">LiRA. Your code is " + digits + ". Again, " + digits + ". Do not share it.</Say></Response>";
    const response = await this.request("https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Calls.json", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { authorization: "Basic " + Buffer.from(accountSid + ":" + authToken).toString("base64") },
      body: new URLSearchParams({ To: to, From: from, Twiml: speech }) });
    if (!response.ok) throw new Error("Twilio refused the code call");
  }

  /** Send only an explicitly configured Twilio Content Template. Free-form message bodies are never accepted. */
  override async sendSms(input: { templateId: string; vars: Record<string, string>; to: string; attemptToken: string }) {
    const template = this.settings.smsTemplates?.[input.templateId];
    if (!template || !this.settings.allowed.includes(input.to)) return { providerRef: "not-allowed" };
    const contentVariables: Record<string, string> = {};
    for (const [position, name] of Object.entries(template.variables ?? {})) {
      const value = input.vars[name];
      if (typeof value !== "string" || value.length > 300) return { providerRef: "failed" };
      contentVariables[position] = value;
    }
    // A Content Template is selected by its account-owned HX SID. Attempt token is an opaque random correlation value.
    const callback = this.settings.publicUrl + "/desk/twilio/sms?attempt=" + encodeURIComponent(input.attemptToken);
    let status = "unknown";
    try {
      const response = await this.request("https://api.twilio.com/2010-04-01/Accounts/" + this.settings.accountSid + "/Messages.json", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
        headers: { authorization: "Basic " + Buffer.from(this.settings.accountSid + ":" + this.settings.authToken).toString("base64") },
        body: new URLSearchParams({ To: input.to, From: this.settings.from, ContentSid: template.contentSid,
          ...(Object.keys(contentVariables).length ? { ContentVariables: JSON.stringify(contentVariables) } : {}), StatusCallback: callback }) });
      const body = await response.json() as { sid?: string; code?: number };
      if (response.ok && body.sid) return { providerRef: body.sid };
      if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) status = "failed";
      console.error("Twilio could not confirm an SMS (error " + Number(body.code ?? response.status) + ")");
    } catch { console.error("Twilio could not be reached for SMS"); }
    return { providerRef: status };
  }

  canSendSms(templateId: string) { return Boolean(this.settings.smsTemplates?.[templateId]); }

  private clipId(language: CallLanguage, text: string) { return createHash("sha256").update(language + "|" + text).digest("hex").slice(0, 32); }

  /** A clip that cannot be made is left out; the call then uses Twilio's own voices. */
  private async record(language: CallLanguage) {
    if (!this.settings.sarvamKey) return;
    for (const text of clips(callScript[language])) {
      const id = this.clipId(language, text);
      if (this.recordings.has(id)) continue;
      // Lines recorded once by scripts/generate-sarvam-audio.ts cost nothing again.
      const saved = new URL("../../../desk-web/audio/" + id + ".wav", import.meta.url);
      if (existsSync(saved)) { this.recordings.set(id, readFileSync(saved)); continue; }
      try {
        const response = await this.request("https://api.sarvam.ai/text-to-speech", {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
          headers: { "api-subscription-key": this.settings.sarvamKey, "content-type": "application/json" },
          body: JSON.stringify({ text, language_code: language + "-IN", model: "bulbul:v3", speech_sample_rate: 8000 }) });
        const audio = ((await response.json()) as { audios?: string[] }).audios?.[0];
        if (!response.ok || !audio) { console.error("Sarvam refused a clip (status " + response.status + ")"); return; }
        this.recordings.set(id, Buffer.from(audio, "base64"));
      } catch { console.error("Sarvam could not be reached"); return; }
    }
  }

  recording(id: string) { return this.recordings.get(id); }

  /** One address or nothing for each line; nothing at all when not one line is recorded. */
  playlist(language: CallLanguage | undefined, lines: string[]) {
    if (!language) return undefined;
    const urls = lines.map(text => this.clipId(language, text)).map(id => this.recordings.has(id) ? this.settings.publicUrl + "/desk/twilio/audio/" + id + ".wav" : undefined);
    return urls.some(Boolean) ? urls : undefined;
  }

  /** Twilio signs the exact public URL plus the sorted form fields with the account's auth token. */
  signed(path: string, form: URLSearchParams, signature: string) {
    const data = this.settings.publicUrl + path + [...form.keys()].sort().map(key => key + form.get(key)).join("");
    const expected = Buffer.from(createHmac("sha1", this.settings.authToken).update(data).digest("base64"));
    const given = Buffer.from(signature);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }
}

const xml = (text: string) => text.replace(/[&<>"]/g, mark => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[mark]!);
const say = (voice: string, text: string) => '<Say voice="Google.' + voice + '-Standard-A" language="' + voice + '">' + xml(text) + "</Say>";

/** The lines of one step in one language. An heir is only marked heard after hearing their own answers back (V2). */
function linesFor(prompt: keyof Lines | "STATUS_BACK", lines: Lines, answers: TwilioCall["answers"]) {
  if (prompt !== "READBACK_CONFIRM" && prompt !== "STATUS_BACK") return [lines[prompt] as string];
  const missing = lines.missing[Number(answers.missing) - 1], wrong = lines.wrong[Number(answers.wrong) - 1];
  return missing && wrong ? [lines.youSaid, missing, wrong, prompt === "STATUS_BACK" ? lines.CHANGE_PRESS_3 : lines.READBACK_CONFIRM] : undefined;
}

/**
 * The instructions for one step, spoken from the heir's-language recordings when there are any, otherwise in
 * Kannada then English. Silence repeats the question once, then ends the call without recording an answer.
 */
export function twiml(prompt: string, action: string, answers: TwilioCall["answers"] = {}, phone?: TwilioTelephony, language?: CallLanguage, family?: FamilyCounts) {
  const told = (lang: CallLanguage, lines: string[] | undefined) => lines && family && prompt === "ITEM_ANYONE_MISSING" ? [familyLine(lang, family), ...lines] : lines;
  const step = (prompt === "STATUS_BACK" || prompt in callScript.en ? prompt : "LATER_GOODBYE") as keyof Lines | "STATUS_BACK";
  const own = language && told(language, linesFor(step, callScript[language], answers));
  const urls = own && phone?.playlist(language, own);
  let voiced: string;
  if (urls && own && language) voiced = urls.map((url, i) => url ? "<Play>" + xml(url) + "</Play>" : say(language + "-IN", own[i]!)).join("");
  else {
    const kannada = told("kn", linesFor(step, callScript.kn, answers)), english = told("en", linesFor(step, callScript.en, answers));
    // Without both answers there is nothing to read back, so stop here.
    if (!kannada || !english) return "<Response><Hangup/></Response>";
    voiced = say("kn-IN", kannada.join(" ")) + say("en-IN", english.join(" "));
  }
  if (["CLOSE_RECEIPT_AND_LEGAL_AID", "LATER_GOODBYE", "NOT_CONFIRMED_GOODBYE", "OBJECTION_NOT_FILED"].includes(step)) return "<Response>" + voiced + "<Hangup/></Response>";
  const ask = '<Gather input="dtmf" numDigits="1" timeout="8" action="' + xml(action) + '">' + voiced + "</Gather>";
  return "<Response>" + ask + ask + "<Hangup/></Response>";
}
