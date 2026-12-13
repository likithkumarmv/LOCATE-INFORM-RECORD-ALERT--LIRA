/** What protects the public face of the desk: who is calling, how often, and whether a form was filled by a patient browser. */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { LiRAError } from "../../packages/contracts/errors.js";

/** Forms anyone can post without signing in; each needs a solved puzzle. */
export const puzzled = ["/v1/public/watchlist", "/v1/public/my-land/code", "/v1/public/feedback", "/desk/reset"];
export const puzzleZeros = "0000";

/** Online the desk sits behind the host's proxy, which names the visitor in a header; on a laptop only the socket counts. */
export const callerIp = (request: IncomingMessage, hosted: boolean) =>
  (hosted ? String(request.headers["cf-connecting-ip"] ?? request.headers["x-forwarded-for"] ?? "").split(",")[0]!.trim().slice(0, 64) : "") || request.socket.remoteAddress || "unknown";

export function createGuard() {
  const secret = randomBytes(32), windows = new Map<string, { until: number; used: number }>(), spent = new Map<string, number>();
  const sign = (text: string) => createHmac("sha256", secret).update(text).digest("hex");
  return {
    // shortcut: counts live in this one process; move them to the database if the desk ever runs as several copies.
    limit(key: string, maximum: number, minutes = 1) {
      const now = Date.now();
      if (windows.size > 5_000) for (const [id, entry] of windows) if (entry.until <= now) windows.delete(id);
      let slot = windows.get(key);
      if (!slot || slot.until <= now) windows.set(key, slot = { until: now + minutes * 60_000, used: 0 });
      if (++slot.used > maximum) throw new LiRAError(429, "RATE_LIMIT");
    },
    puzzle() {
      const body = (Date.now() + 5 * 60_000) + "." + randomBytes(12).toString("hex");
      return { challenge: body + "." + sign(body), zeros: puzzleZeros };
    },
    /** "challenge:number", solved once, within five minutes. */
    proof(header: unknown) {
      const [challenge = "", answer = ""] = String(header ?? "").slice(0, 200).split(":");
      const [expires = "", salt = "", mac = ""] = challenge.split(".");
      const expected = sign(expires + "." + salt), now = Date.now();
      if (mac.length !== expected.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(expected)) || Number(expires) < now || spent.has(challenge) ||
        !createHash("sha256").update(challenge + ":" + answer).digest("hex").startsWith(puzzleZeros)) throw new LiRAError(403, "PUZZLE_REQUIRED");
      for (const [old, until] of spent) if (until < now) spent.delete(old);
      spent.set(challenge, Number(expires));
    },
  };
}
