/** The plain arithmetic and fixed rules behind the partition sheet, the dispute tracker, the appraiser's lower figure and hectare records. */
import type { Extent } from "./land.js";

/** Maharashtra records areas in hectare and are. 1 gunta is 101.1714 square metres. */
export function fromHectare(hectare: number, are: number): Extent {
  let annas = Math.round((hectare * 100 + are) / 1.011714 * 16);
  const acres = Math.floor(annas / 640);
  annas -= acres * 640;
  return { acres, guntas: Math.floor(annas / 16), annas: annas % 16 };
}

export interface Part { token: string; guntas: number; where: string }
export interface PartitionPerson { token: string; alive: boolean; minor: boolean }
/** A proposal is only checked, never judged fair: does it fit the land, who is left without a part, is a child's part in it. */
export function partitionCheck(parts: Part[], totalGuntas: number, people: PartitionPerson[]) {
  const planned = +parts.reduce((sum, part) => sum + part.guntas, 0).toFixed(2), has = new Set(parts.filter(part => part.guntas > 0).map(part => part.token));
  return {
    totalGuntas: +totalGuntas.toFixed(2), plannedGuntas: planned, leftGuntas: +(totalGuntas - planned).toFixed(2), over: planned > totalGuntas + 0.01,
    without: people.filter(person => person.alive && !has.has(person.token)).map(person => person.token), minors: people.filter(person => person.minor && has.has(person.token)).map(person => person.token),
  };
}

export const disputeSteps = ["TALKING", "MEDIATION", "DLSA", "SURVEY", "REVENUE_COURT", "CIVIL_COURT", "SETTLED"] as const;
export type DisputeStep = typeof disputeSteps[number];
/** What usually comes after the last thing that happened. It suggests; the family and the offices decide. */
export function disputeNext(last: DisputeStep | undefined, facts: { boundary: boolean; mediation: boolean }) {
  if (!last) return "GO_TALK";
  if (last === "TALKING") return facts.mediation ? "GO_MEDIATION" : "GO_DLSA";
  if (last === "MEDIATION") return "GO_DLSA";
  if (last === "DLSA") return facts.boundary ? "GO_SURVEY" : "GO_COURT";
  if (last === "SURVEY") return "GO_REVENUE_COURT";
  return last === "SETTLED" ? "GO_RECORD_END" : "GO_HEARING";
}

/** A bank's appraiser may only pull figures down: every rupee figure is scaled to the highest one they will stand behind. */
export function capFigures<R extends { hardBlock: boolean; distressLowInr: number | null; realizableMidInr: number | null; adjustedHighInr: number | null; netRealizableEquityInr: number | null; safeLoanCeilingInr: number; bankableLtv: number }>(result: R, capInr: number | undefined, owedInr: number): R & { capped: boolean } {
  if (!capInr || result.hardBlock || !result.adjustedHighInr || result.adjustedHighInr <= capInr) return { ...result, capped: false };
  const by = capInr / result.adjustedHighInr, scaled = (value: number | null) => value === null ? null : Math.round(value * by);
  const equity = Math.max(0, (scaled(result.realizableMidInr) ?? 0) - owedInr);
  return { ...result, distressLowInr: scaled(result.distressLowInr), realizableMidInr: scaled(result.realizableMidInr), adjustedHighInr: scaled(result.adjustedHighInr),
    netRealizableEquityInr: equity, safeLoanCeilingInr: Math.round(equity * result.bankableLtv), capped: true };
}
