/** Price tiers, the UPI link and operator pay. LiRA never moves money: it writes the link and records what people report. */
export const tiers = {
  TIER_1A_299: { retainer: 99, balance: 200 }, TIER_1B_499: { retainer: 149, balance: 350 },
  TIER_2_BANK_999: { retainer: 999, balance: 0 }, TIER_3_B2G_120: { retainer: 120, balance: 0 },
} as const;
export type Tier = keyof typeof tiers;
export const neutralShare = (amountInr: number) => Math.round(amountInr * 10) / 100;
export const operatorPay = { baseInr: 35, qualityBonusInr: 50, whistleblowerInr: 500 } as const;
export function upiLink(vpa: string, payee: string, ref: string, amountInr: number) {
  const q = (value: string) => encodeURIComponent(value);
  return "upi://pay?pa=" + q(vpa).replace("%40", "@") + "&pn=" + q(payee) + "&tr=" + q(ref) + "&tn=" + q("LiRA Case Verification") + "&am=" + amountInr + "&cu=INR";
}
