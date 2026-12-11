import type { LandType } from "../contracts/model.js";
import { restrictedLand } from "./landType.js";

export type Answer = "YES" | "NO" | "UNKNOWN";
export interface SellInput {
  landType: LandType;
  /** Karnataka Land Reforms Act s.79-A/B ceiling, s.80 bar on sale to non-agriculturists, s.6C-style preferential right of co-sharers. */
  ceilingExcess: Answer; s80Restricted: Answer; preferentialRight: Answer;
  minorHasShare: Answer; rccmsCasePending: Answer;
}
export const sellCheckCodes = ["LAND_TYPE", "CEILING", "S80_BUYER", "PREFERENTIAL_RIGHT", "MINOR_SHARE", "RCCMS_PENDING"] as const;

/**
 * T70: pack-driven sell checks. Any red flag or unknown answer means "not ready"; LIRA never says "ready to sell" while
 * one is open. Returns codes only; the pack supplies the wording.
 */
export function sellChecks(input: SellInput, codes: readonly string[] = sellCheckCodes) {
  const state = (code: string): "RED" | "UNKNOWN" | "CLEAR" => {
    if (code === "LAND_TYPE") return restrictedLand(input.landType) ? "RED" : input.landType === "UNKNOWN" ? "UNKNOWN" : "CLEAR";
    const answer = { CEILING: input.ceilingExcess, S80_BUYER: input.s80Restricted, PREFERENTIAL_RIGHT: input.preferentialRight,
      MINOR_SHARE: input.minorHasShare, RCCMS_PENDING: input.rccmsCasePending }[code];
    return answer === "YES" ? "RED" : answer === "NO" ? "CLEAR" : "UNKNOWN";
  };
  const items = codes.map(code => ({ code, state: state(code) }));
  const red = items.filter(item => item.state === "RED").map(item => item.code);
  const unknown = items.filter(item => item.state === "UNKNOWN").map(item => item.code);
  return { items, red, unknown, label: red.length ? "NOT_READY_RED_FLAG" as const : unknown.length ? "NOT_READY_CHECK_PENDING" as const : "NO_RED_FLAG_FOUND" as const };
}
