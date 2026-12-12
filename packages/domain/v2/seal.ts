import { createHash } from "node:crypto";
import { canonical } from "../statements.js";

export const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
export const sealOf = (payload: unknown, prevHash: string) => sha256(canonical({ payload, prevHash }));
export const disclaimer = "Not a title certificate. Not legal notice. Information, not legal advice.";

/** A pre-filled annex for BSA 2023 section 63(4). The signature lines stay blank: only the people named can certify. */
export function certificate(hash: string, sealedAtIST: string, device: string) {
  return {
    partA: { heading: "Part A - custodian / operator", role: "Desk operator", source: device, hash, algorithm: "SHA-256", sealedAtIST, place: "", signature: "" },
    partB: { heading: "Part B - technical expert", role: "Technical system administrator", source: device, hash, algorithm: "SHA-256", sealedAtIST, place: "", signature: "" },
  };
}
export const istNow = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 19).replace("T", " ") + " IST";
