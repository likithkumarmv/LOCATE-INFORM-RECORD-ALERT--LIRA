import { generateKeyPairSync, sign } from "node:crypto";
import type { LogSigner } from "../../../packages/domain/ports.js";

/** EMULATOR/CI stand-in for the Cloud KMS log-signing key: an in-memory EC P-256 key per process. */
export class LocalLogSigner implements LogSigner {
  readonly kind = "FAKE" as const;
  readonly keyVersion = "local-p256-1";
  private readonly keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
  async sign(message: string) { return sign("sha256", Buffer.from(message), this.keys.privateKey).toString("base64"); }
  publicKeyPem() { return this.keys.publicKey.export({ type: "spki", format: "pem" }).toString(); }
}
