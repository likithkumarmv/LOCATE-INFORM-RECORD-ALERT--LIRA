/** M6 alert rules (A02, A05, A06, A09, A13, V12). Pure: no clock, no I/O. */
export const officialKinds = ["OFFICIAL_NOTICE_DATE", "BHOOMI_OUTCOME", "CHARGE_DETECTED"] as const;
export type OfficialKind = typeof officialKinds[number];
export type WatchKind = "STAGE" | "NAME" | "CHARGE";

export const watchKindFor: Record<OfficialKind, WatchKind> = { OFFICIAL_NOTICE_DATE: "STAGE", BHOOMI_OUTCOME: "NAME", CHARGE_DETECTED: "CHARGE" };
export const templateFor: Record<OfficialKind | "OUTCOME_DIFF", string> = {
  OFFICIAL_NOTICE_DATE: "NOTICE_DATE_KN", BHOOMI_OUTCOME: "OUTCOME_KN", CHARGE_DETECTED: "CHARGE_KN", OUTCOME_DIFF: "OUTCOME_DIFFERS_KN" };

/**
 * V12: the date printed on the official paper is quoted exactly as written. LIRA never parses it, adds days to it
 * or states a deadline, so the only variable an alert carries is that text.
 */
export function alertVars(officialDateText: string): { officialDate: string } {
  const text = officialDateText.trim();
  if (!text || text.length > 40) throw new Error("V12: official date text required, as printed");
  return { officialDate: text };
}

/** A13: who is on the file but missing from the official outcome, and how many in the outcome are not on the file. */
export function outcomeDiff(fileTokens: string[], outcomeTokens: string[], unlistedInOutcome: number) {
  const outcome = new Set(outcomeTokens);
  const missing = fileTokens.filter(token => !outcome.has(token)).sort();
  return { missing, unlistedInOutcome, differs: missing.length > 0 || unlistedInOutcome > 0 };
}
