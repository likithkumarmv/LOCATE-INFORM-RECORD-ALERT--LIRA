import type { IdentityTier } from "../contracts/model.js";

/**
 * R08 identity tiers. Never knowledge-based questions, voice matching or an applicant's selfie of the heir.
 * A: code sent by SMS to the heir's own counting number and entered on the call (shared phone if not their own).
 * B: in person with the heir's code, or a named referee. C: Aadhaar offline verification (masked; never stored in full, V11).
 */
export function tierFor(input: { channel: "CALL" | "CALLBACK" | "IN_PERSON"; smsCodeOk?: boolean; ownPhone: boolean; heirCodeOk?: boolean; referee?: boolean; aadhaarOfflineOk?: boolean }): IdentityTier {
  if (input.aadhaarOfflineOk) return "TIER_C_AADHAAR";
  if (input.channel === "IN_PERSON") return input.heirCodeOk ? "TIER_B_IN_PERSON" : input.referee ? "TIER_B_REFEREE" : "NONE";
  if (input.smsCodeOk) return input.ownPhone ? "TIER_A_HANDSET" : "TIER_A_SHARED_PHONE";
  return "NONE";
}
