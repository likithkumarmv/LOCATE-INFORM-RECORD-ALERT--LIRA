import type { ContactPoint } from "../contracts/model.js";

/** Normalises an Indian number to +91 form; returns undefined for anything that is not a plausible number. */
export function normalizeNumber(kind: ContactPoint["kind"], raw: string): string | undefined {
  const digits = raw.replace(/[\s\-().]/g, "").replace(/^\+?91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, "");
  if (!/^\d+$/.test(digits)) return undefined;
  if (kind === "MOBILE" || kind === "WHATSAPP") return /^[6-9]\d{9}$/.test(digits) ? "+91" + digits : undefined;
  if (kind === "LANDLINE") return /^[1-9]\d{9}$/.test(digits) ? "+91" + digits : undefined;
  return undefined;
}

/**
 * L11: a number counts as a real route to the heir only if it came from the heir themself or their own document,
 * or from two different non-applicant heirs. The applicant's word alone, or an operator's entry, never counts.
 */
export function counts(provenance: ContactPoint["provenance"]): boolean {
  if (provenance.some(row => row.source === "HEIR_SELF" || row.source === "HEIR_OWN_DOC")) return true;
  const independent = new Set(provenance.filter(row => row.source === "NON_APPLICANT_HEIR" && row.byPersonId).map(row => row.byPersonId));
  return independent.size >= 2;
}

/** Days a number stays blocked after one new case, unless a central reviewer adds it (S17). */
export const reuseWindowDays = 30;
/** Minimum opt-out period (I12, V10). */
export const dncDays = 90;
