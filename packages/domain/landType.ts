import type { LandType } from "../contracts/model.js";

// Words printed on RTC/mutation extracts that mark restricted land. Codes first, then English and Kannada words.
const patterns: [Exclude<LandType, "PRIVATE" | "UNKNOWN">, RegExp][] = [
  ["PTCL", /\bPTCL\b|SC\s*\/\s*ST\s+grant|ಪಿಟಿಸಿಎಲ್/i],
  ["GRANT", /\bgrant(ed)?\b|darkhast|\binam\b|ದರಖಾಸ್ತು|ಮಂಜೂರು|ಇನಾಂ/i],
  ["TRUST", /\btrust\b|\bwaqf\b|\bmutt\b|ಟ್ರಸ್ಟ್|ವಕ್ಫ್/i],
  ["GOVERNMENT", /\bgovernment\b|\bsarkari\b|gomala|ಸರ್ಕಾರಿ|ಗೋಮಾಳ/i],
  ["INSTITUTIONAL", /\binstitution(al)?\b|\bsociety\b/i],
];

/** L08/T70: classify land from source text. Unknown text stays UNKNOWN, never PRIVATE. */
export function landTypeOf(text: string): LandType {
  return patterns.find(([, pattern]) => pattern.test(text))?.[0] ?? (/\bprivate\b|ಖಾಸಗಿ/i.test(text) ? "PRIVATE" : "UNKNOWN");
}
export const restrictedLand = (type: LandType) => type !== "PRIVATE" && type !== "UNKNOWN";
