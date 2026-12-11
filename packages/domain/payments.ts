import { createHmac, timingSafeEqual } from "node:crypto";
import type { Person } from "../contracts/model.js";

export type Waiver = "WOMAN_HEIR_OPENER" | "BPL" | "HEIR_WATCH";

/**
 * V17: the applicant's fee is one fixed number. It takes no case, heir count, attempt or outcome, so nothing about
 * outreach can change what the applicant pays.
 */
export const deskFee = (feePaise: string) => feePaise;

/** Waivers: a woman heir opening the file (from the family graph), BPL or heir-watch (staff-attested). */
export function waiverFor(applicant: Pick<Person, "sexReported"> | undefined, attested: { bpl?: boolean; heirWatch?: boolean }): Waiver | undefined {
  if (applicant?.sexReported === "F") return "WOMAN_HEIR_OPENER";
  return attested.bpl ? "BPL" : attested.heirWatch ? "HEIR_WATCH" : undefined;
}

/** Razorpay signs the raw request body with HMAC-SHA256 and the webhook secret. */
export function verifyRazorpaySignature(rawBody: Buffer, signature: string | undefined, secret: string) {
  const given = Buffer.from(signature ?? "", "hex");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** B05: what the neutral fund pays per verified outreach step, in paise. Every amount is paid by the neutral fund, never the applicant. */
export const ledgerRates = { VERIFIED_VISIT: 15_000, HEIR_REACHED_BONUS: 5_000, LETTER: 3_000, ESCALATION: 8_000 } as const;
