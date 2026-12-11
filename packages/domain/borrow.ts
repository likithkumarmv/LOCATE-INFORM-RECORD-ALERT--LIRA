import type { CaseInput } from "../contracts/model.js";

/** RBI collateral-free agricultural loan limit used by the pack (₹2,00,000), in paise. */
export const collateralFreeFarmPaise = 20_000_000n;

/**
 * T69: for a borrow case the loan amount is asked first. A farm loan within the collateral-free limit needs no
 * land packet, so LIRA says so and skips it.
 */
export function borrowFirstStep(input: Pick<CaseInput, "goal" | "loanAmountPaise" | "loanPurpose">, limitPaise = collateralFreeFarmPaise) {
  if (input.goal !== "borrow") return { step: "NOT_BORROW" as const, skipPacket: false };
  if (!input.loanAmountPaise) return { step: "ASK_LOAN_AMOUNT" as const, skipPacket: false };
  const small = input.loanPurpose === "AGRICULTURE" && BigInt(input.loanAmountPaise) <= limitPaise;
  return small ? { step: "COLLATERAL_FREE_FARM_LOAN" as const, skipPacket: true } : { step: "LAND_PACKET" as const, skipPacket: false };
}
