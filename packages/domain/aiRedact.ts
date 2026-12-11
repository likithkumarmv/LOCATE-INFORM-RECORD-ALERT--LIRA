import { block } from "../contracts/errors.js";

const dropKeys = /^(phone|mobile|number|msisdn|address|aadhaar|aadhar|email|name|names|fullName|contact|contacts|lookup|cipher|hint|village|pincode)$/i;
const twelveDigits = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
const phoneLike = /(\+?\d[\d\s().-]{8,}\d)/g;

/**
 * V16: what may leave for an AI provider. Contact and name fields are dropped, long digit runs are blanked, and a payload
 * that mentions a protected person is refused outright (no partial family is sent).
 */
export function redactForAi<T>(value: T): T {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === "object") {
      const row = node as Record<string, unknown>;
      if (row.protected === true) throw block("PROTECTED_PERSON_IN_AI_INPUT");
      return Object.fromEntries(Object.entries(row).filter(([key]) => !dropKeys.test(key)).map(([key, item]) => [key, walk(item)]));
    }
    return typeof node === "string" ? node.replace(twelveDigits, "[REDACTED]").replace(phoneLike, "[REDACTED]") : node;
  };
  return walk(value) as T;
}
