import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { LiRAError } from "../../packages/contracts/errors.js";

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1);
    return "{" + entries.map(([key, item]) => JSON.stringify(key) + ":" + canonical(item)).join(",") + "}";
  }
  return JSON.stringify(value) ?? "null";
}
export function digest(value: unknown) { return createHash("sha256").update(canonical(value)).digest("hex"); }
export function withoutStorage<T extends object>(row: T): T {
  const { schemaVersion: _version, storedAt: _stored, ...value } = row as T & { schemaVersion?: number; storedAt?: unknown };
  void _version;
  void _stored;
  return value as T;
}
const invalid = () => new LiRAError(400, "INVALID_CURSOR");
export class Cursor {
  constructor(private readonly secret: string) {}
  private sign(value: string) { return createHmac("sha256", this.secret).update(value).digest("base64url"); }
  encode(scope: string, position: readonly [string, string], now: string) {
    const payload = Buffer.from(JSON.stringify({ scope, position, expires: Date.parse(now) + 15 * 60_000 })).toString("base64url");
    return payload + "." + this.sign(payload);
  }
  decode(value: string | undefined, scope: string, now: string): [string, string] | undefined {
    if (!value) return undefined;
    const [payload, signature, extra] = value.split(".");
    if (!payload || !signature || extra || !/^[A-Za-z0-9_-]+$/.test(payload)) throw invalid();
    const expected = this.sign(payload);
    if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw invalid();
    try {
      const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      if (decoded.scope !== scope || decoded.expires <= Date.parse(now) ||
        !Array.isArray(decoded.position) || decoded.position.length !== 2 || decoded.position.some((item: unknown) => typeof item !== "string")) throw invalid();
      return decoded.position;
    } catch { throw invalid(); }
  }
}

