import { createHmac, timingSafeEqual } from "node:crypto";
import { FakeTelephony } from "./fake.js";
import type { LiveCall } from "./bolna.js";

/** Real voice calls through Twilio, only to numbers listed by the owner of the deployment (docs/TWILIO.md). */
export interface TwilioSettings { accountSid: string; authToken: string; from: string; allowed: string[]; publicUrl: string }
export interface TwilioCall extends LiveCall { prompt?: string; answers: { missing?: string; wrong?: string }; reported?: boolean }

export class TwilioTelephony extends FakeTelephony {
  readonly live: TwilioCall[] = [];
  constructor(webhookToken: string, private readonly settings: TwilioSettings, private readonly request: typeof fetch = fetch) { super(webhookToken); }

  /** A call that cannot be placed is recorded as such; nothing is ever pretended. SMS is not sent by this adapter. */
  override async startCall(input: { attemptToken: string; to: string; scriptVersion: string }) {
    const { accountSid, authToken, from, allowed, publicUrl } = this.settings;
    let executionId = "", status = "not-allowed";
    if (allowed.includes(input.to)) {
      status = "failed";
      const hook = (path: string) => publicUrl + "/desk/twilio/" + path + "?call=" + encodeURIComponent(input.attemptToken);
      try {
        const response = await this.request("https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Calls.json", {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
          headers: { authorization: "Basic " + Buffer.from(accountSid + ":" + authToken).toString("base64") },
          body: new URLSearchParams({ To: input.to, From: from, Url: hook("voice"), StatusCallback: hook("status") }) });
        const body = await response.json() as { sid?: string; code?: number };
        if (response.ok && body.sid) { executionId = body.sid; status = "queued"; }
        // The error code only: Twilio's message can repeat the number.
        else console.error("Twilio refused a call (error " + Number(body.code ?? response.status) + ")");
      } catch { console.error("Twilio could not be reached"); }
    }
    this.live.push({ attemptToken: input.attemptToken, executionId, to: input.to, status, answers: {} });
    return { providerRef: executionId || status };
  }

  /** Twilio signs the exact public URL plus the sorted form fields with the account's auth token. */
  signed(path: string, form: URLSearchParams, signature: string) {
    const data = this.settings.publicUrl + path + [...form.keys()].sort().map(key => key + form.get(key)).join("");
    const expected = Buffer.from(createHmac("sha1", this.settings.authToken).update(data).digest("base64"));
    const given = Buffer.from(signature);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }
}

/** [Kannada, English] for each prompt of the call script. Keypad answers only, so nothing is guessed from speech. */
const spoken: Record<string, [string, string]> = {
  OPENING_SAFETY_DPDP: ["ನಮಸ್ಕಾರ. ಇದು ಲಿರಾ. ಕುಟುಂಬದ ಜಮೀನು ದಾಖಲೆಯ ಬಗ್ಗೆ ಕರೆ. ಇದು ಮಾಹಿತಿ ಮಾತ್ರ, ಕಾನೂನು ನೋಟಿಸ್ ಅಲ್ಲ. ನೀವು ಒತ್ತುವ ಉತ್ತರಗಳನ್ನು ಪ್ರಕರಣದಲ್ಲಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ. ಈಗ ಮಾತನಾಡುವುದು ಸುರಕ್ಷಿತವಾಗಿದ್ದರೆ 1 ಒತ್ತಿ. ನಂತರ ಕರೆ ಬೇಕಿದ್ದರೆ 9. ಸಿಬ್ಬಂದಿಯೊಂದಿಗೆ ಮಾತನಾಡಲು 0.",
    "This is LiRA, calling about a family land record. This is information, not a legal notice. The keys you press are saved in the case file. If it is safe to talk now, press 1. To be called later, press 9. To speak to a person, press 0."],
  ITEM_ANYONE_MISSING: ["ಹಕ್ಕುದಾರರಾಗಬೇಕಾದ ಯಾರಾದರೂ ಕುಟುಂಬದ ಪಟ್ಟಿಯಿಂದ ಬಿಟ್ಟುಹೋಗಿದ್ದಾರೆಯೇ? ಯಾರೂ ಇಲ್ಲದಿದ್ದರೆ 1. ಯಾರೋ ಬಿಟ್ಟುಹೋಗಿದ್ದರೆ 2. ಪಟ್ಟಿಗೆ ಆಕ್ಷೇಪಣೆ ಇದ್ದರೆ 3.",
    "Is anyone who should inherit missing from the family list? Press 1 if nobody is missing, 2 if someone is missing, 3 if you dispute the list."],
  ITEM_ANYONE_WRONG: ["ದಾಖಲೆಯಲ್ಲಿ ಏನಾದರೂ ತಪ್ಪಿದೆಯೇ? ತಪ್ಪಿಲ್ಲದಿದ್ದರೆ 1. ತಪ್ಪಿದ್ದರೆ 2. ಆಕ್ಷೇಪಣೆ ಇದ್ದರೆ 3.",
    "Is anything in the family details wrong? Press 1 if nothing is wrong, 2 if something is wrong, 3 if you dispute it."],
  READBACK_CONFIRM: ["ಇದು ಸರಿಯಾಗಿದ್ದರೆ 1 ಒತ್ತಿ. ಮತ್ತೆ ಉತ್ತರಿಸಲು 2.", "If this is right, press 1. To answer again, press 2."],
  CONSENT_RECORD_RETAIN_ALERT: ["ನಿಮ್ಮ ಉತ್ತರವನ್ನು ಉಳಿಸಿಕೊಂಡು, ದಾಖಲೆ ಬದಲಾದರೆ ನಿಮಗೆ ತಿಳಿಸಬಹುದೇ? ಹೌದಾದರೆ 1, ಬೇಡವಾದರೆ 2.", "May we keep your answer and tell you if this record changes? Press 1 for yes, 2 for no."],
  CLOSE_RECEIPT_AND_LEGAL_AID: ["ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ಉತ್ತರ ದಾಖಲಾಗಿದೆ. ಜಿಲ್ಲಾ ಕಾನೂನು ಸೇವಾ ಪ್ರಾಧಿಕಾರದಿಂದ ಉಚಿತ ಕಾನೂನು ನೆರವು ಸಿಗುತ್ತದೆ.", "Thank you. Your answer is recorded. Free legal aid is available from the District Legal Services Authority."],
  LATER_GOODBYE: ["ಸರಿ. ಧನ್ಯವಾದಗಳು.", "All right. Thank you."],
};
const said = { missing: { "1": ["ಯಾರೂ ಬಿಟ್ಟುಹೋಗಿಲ್ಲ", "nobody is missing"], "2": ["ಯಾರೋ ಬಿಟ್ಟುಹೋಗಿದ್ದಾರೆ", "someone is missing"], "3": ["ಪಟ್ಟಿಗೆ ಆಕ್ಷೇಪಣೆ ಇದೆ", "you dispute the list"] },
  wrong: { "1": ["ತಪ್ಪಿಲ್ಲ", "nothing is wrong"], "2": ["ತಪ್ಪಿದೆ", "something is wrong"], "3": ["ಆಕ್ಷೇಪಣೆ ಇದೆ", "you dispute the details"] } } as const;
const xml = (text: string) => text.replace(/[&<>"]/g, mark => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[mark]!);
const say = (kannada: string, english: string) => '<Say voice="Google.kn-IN-Standard-A" language="kn-IN">' + xml(kannada) + '</Say><Say voice="Google.en-IN-Standard-A" language="en-IN">' + xml(english) + "</Say>";

/** The instructions for one step. Silence repeats the question once, then ends the call without recording an answer. */
export function twiml(prompt: string, action: string, answers: TwilioCall["answers"] = {}) {
  let [kannada, english] = spoken[prompt] ?? spoken.LATER_GOODBYE!;
  if (prompt === "CLOSE_RECEIPT_AND_LEGAL_AID" || prompt === "LATER_GOODBYE") return "<Response>" + say(kannada, english) + "<Hangup/></Response>";
  if (prompt === "READBACK_CONFIRM") {
    const missing = said.missing[answers.missing as "1"], wrong = said.wrong[answers.wrong as "1"];
    // An heir is only marked heard after hearing their own answers back (V2); without them, stop here.
    if (!missing || !wrong) return "<Response><Hangup/></Response>";
    kannada = "ನೀವು ಹೇಳಿದ್ದು: " + missing[0] + ", " + wrong[0] + ". " + kannada;
    english = "You said: " + missing[1] + ", and " + wrong[1] + ". " + english;
  }
  const ask = '<Gather input="dtmf" numDigits="1" timeout="8" action="' + xml(action) + '">' + say(kannada, english) + "</Gather>";
  return "<Response>" + ask + ask + "<Hangup/></Response>";
}
