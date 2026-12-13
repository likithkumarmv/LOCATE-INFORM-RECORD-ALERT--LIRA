import { createHash } from "node:crypto";
import { canonical } from "../statements.js";

export const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
export const sealOf = (payload: unknown, prevHash: string) => sha256(canonical({ payload, prevHash }));
export interface Parcel { district: string; taluk: string; hobli: string; village: string; surveyNumber: string; hissaNumber: string }
/** The same land however it is typed: spaces, capitals and punctuation do not make a new parcel. */
export const parcelKey = (p: Parcel) => sha256([p.district, p.taluk, p.hobli, p.village, p.surveyNumber, p.hissaNumber]
  .map(part => part.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}/]/gu, "").replace(/(^|\/)0+(?=\p{N})/gu, "$1")).join("|"));
export const disclaimer = "Not a title certificate. Not legal notice. Information, not legal advice.";

/** A pre-filled annex for BSA 2023 section 63(4). The signature lines stay blank: only the people named can certify. */
export function certificate(hash: string, sealedAtIST: string, device: string) {
  return {
    partA: { heading: "Part A - custodian / operator", role: "Desk operator", source: device, deviceId: device, hash, algorithm: "SHA-256", sealedAtIST, place: "", signature: "" },
    partB: { heading: "Part B - technical expert", role: "Technical system administrator", source: device, deviceId: "", hash, algorithm: "SHA-256", sealedAtIST, place: "", signature: "" },
  };
}
export const istNow = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 19).replace("T", " ") + " IST";
