export const intendedUses = ["FIRST_CONTACT", "HEADSUP", "READBACK", "RECEIPT", "ALERT", "OBJECTION_HELP"] as const;
export type IntendedUse = typeof intendedUses[number];
export type LintCode = "ASKS_CONSENT_TO_TRANSFER" | "ASKS_SHARE_CLAIM" | "ASKS_MONEY_OR_OTP" | "MISSING_DPDP_NOTICE" | "MISSING_OPT_OUT" | "NAMES_RELATIVE" | "COMPUTES_DEADLINE" | "TOO_LONG";
export interface LintInput { channel: "SMS" | "IVR"; intendedUse: IntendedUse; text: string }

/** Two Unicode SMS segments (67 characters each once concatenated). */
export const maxSmsChars = 134;

const negated = /\b(never|not|no one|don't|do not|won't)\b|ಎಂದಿಗೂ|ಕೇಳುವುದಿಲ್ಲ|ಇಲ್ಲ\b/i;
const banned: [LintCode, RegExp][] = [
  ["ASKS_CONSENT_TO_TRANSFER", /do you agree|\bagree(s|d)?\b.*\b(transfer|mutation|sale)\b|\bconsent to (the )?(transfer|mutation|sale)\b|ಒಪ್ಪುತ್ತೀರಾ|ವರ್ಗಾವಣೆಗೆ ಒಪ್ಪ/i],
  ["ASKS_SHARE_CLAIM", /claim (your |the )?share|give up (your )?share|relinquish|waive|do you want (your )?share|ಪಾಲು ಬಿಟ್ಟು|ಪಾಲನ್ನು ಕ್ಲೇಮ್/i],
  ["ASKS_MONEY_OR_OTP", /\b(OTP|PIN|CVV|password|bank account|UPI|pay|payment|fee|money)\b|₹|\bRs\.?\s*\d|ಒಟಿಪಿ|ಹಣ|ಪಾವತಿ/i],
  // V12: an alert quotes the printed date through {officialDate}; any wording that sets or computes a deadline is out.
  ["COMPUTES_DEADLINE", /\bdeadline\b|\blast date\b|\bwithin \d+ days?\b|\bby \d{1,2}[-/.]\d{1,2}|ಕೊನೆಯ ದಿನಾಂಕ|ದಿನಗಳೊಳಗೆ/i],
];
const dpdp = /DPDP|data protection|ದತ್ತಾಂಶ ರಕ್ಷಣೆ|\{dpdpNotice\}/i;
const optOut = /\bSTOP\b|press 9|opt.?out|ನಿಲ್ಲಿಸಲು|\{optOut\}/i;
const relativeName = /\{(name|relative|heirName|deceasedName|fatherName|motherName)\}/i;

/** V4/T46/T62: deterministic and authoritative. A sentence that only says LIRA never does the banned thing is allowed. */
export function scriptLint(input: LintInput) {
  const violations: { code: LintCode; detail: string }[] = [];
  const add = (code: LintCode, detail: string) => { if (!violations.some(row => row.code === code)) violations.push({ code, detail }); };
  const sentences = input.text.split(/(?<=[.?!।])\s+|\n+/).filter(Boolean);
  for (const sentence of sentences) {
    if (negated.test(sentence)) continue;
    for (const [code, pattern] of banned) if (pattern.test(sentence)) add(code, sentence.slice(0, 120));
  }
  if (["FIRST_CONTACT", "HEADSUP"].includes(input.intendedUse)) {
    const at = input.text.search(dpdp), ask = input.text.indexOf("?");
    if (at < 0 || (ask >= 0 && at > ask)) add("MISSING_DPDP_NOTICE", "The notice must come before any question");
  }
  if (["FIRST_CONTACT", "HEADSUP", "ALERT"].includes(input.intendedUse) && !optOut.test(input.text)) add("MISSING_OPT_OUT", "Say how to stop");
  if (input.channel === "SMS" && relativeName.test(input.text)) add("NAMES_RELATIVE", "SMS may reach a shared phone: no relative names");
  if (input.channel === "SMS" && [...input.text].length > maxSmsChars) add("TOO_LONG", [...input.text].length + " characters, limit " + maxSmsChars);
  return { ok: violations.length === 0, violations };
}
