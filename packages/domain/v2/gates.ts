/** Legal warnings and the mediation gate. Each code is a reason to ask or refer; none decides who owns anything. */
export interface GateInput {
  religion?: string; acquisition?: string; priorPartition?: string; will?: string;
  hasMinorHeir: boolean; anyHeirNotReached: boolean; anyHeirProtected: boolean;
  forgerySuspected: boolean; notarisedRelinquishment: boolean; willShareOverOneThird: boolean; agricultural: boolean;
}
export function framework(religion?: string) {
  return ["HINDU", "BUDDHIST", "JAIN", "SIKH"].includes(religion ?? "") ? "HINDU_HSA_2005" as const
    : religion === "MUSLIM" ? "MUSLIM_SHARIAT_1937" as const
    : religion === "CHRISTIAN" || religion === "PARSI" ? "CHRISTIAN_ISA_1925" as const : "UNCERTAIN" as const;
}
export function legalGates(input: GateInput) {
  const law = framework(input.religion);
  const warnings: string[] = [];
  if (law === "HINDU_HSA_2005") {
    warnings.push("DAUGHTERS_ARE_COPARCENERS");
    if (input.priorPartition === "ORAL") warnings.push("INVALID_ORAL_PARTITION_WARNING");
  }
  if (law === "MUSLIM_SHARIAT_1937") {
    if (input.agricultural) warnings.push("ADVOCATE_REQUIRED_MUSLIM_AGRI_CARVEOUT");
    if (input.willShareOverOneThird) warnings.push("MUSLIM_WILL_ONE_THIRD_CAP");
  }
  if (law === "CHRISTIAN_ISA_1925" && input.will === "YES") warnings.push("PROBATE_LIKELY_REQUIRED_FLAG");
  if (law === "UNCERTAIN") warnings.push("PERSONAL_LAW_UNCONFIRMED");
  if (input.hasMinorHeir) warnings.push("MINOR_COURT_PERMISSION_REQUIRED");
  if (input.notarisedRelinquishment) warnings.push("BLOCKER_REGISTERED_RELEASE_REQUIRED");
  const blocks: string[] = [];
  if (input.hasMinorHeir) blocks.push("MINOR_INVOLVED");
  if (input.forgerySuspected) blocks.push("FORGERY_SUSPECTED");
  if (input.anyHeirNotReached) blocks.push("UNREACHED_HEIR");
  if (input.anyHeirProtected) blocks.push("HEIR_PROTECTED");
  return { personalLaw: law, warnings, mediationEligible: blocks.length === 0, mediationBlockReasons: blocks };
}
