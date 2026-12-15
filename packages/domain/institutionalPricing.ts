/**
 * Proposed institutional pricing. Amounts are integer paise.
 * This calculates charges only. It does not create an invoice or collect funds.
 */
export const institutionalPricing = {
  familyPaise: 0,
  programmePerCasePaise: 20_000,
  branchMonthlyPaise: 500_000,
} as const;

export type FundingModel = "PROGRAMME" | "BRANCH";

export function institutionalCharge(model: FundingModel, caseCount: number) {
  if (model !== "PROGRAMME" && model !== "BRANCH") throw new RangeError("Invalid funding model");
  if (!Number.isSafeInteger(caseCount) || caseCount < 0) throw new RangeError("Invalid case count");
  const programmePaise = model === "PROGRAMME" ? caseCount * institutionalPricing.programmePerCasePaise : 0;
  const branchPaise = model === "BRANCH" ? institutionalPricing.branchMonthlyPaise : 0;
  if (!Number.isSafeInteger(programmePaise)) throw new RangeError("Charge exceeds safe integer range");
  return { familyPaise: 0, programmePaise, branchPaise, totalPaise: programmePaise + branchPaise };
}
