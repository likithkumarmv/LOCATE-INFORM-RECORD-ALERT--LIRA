import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { LiRAError } from "../../../packages/contracts/errors.js";
import type { ContactKeys } from "../../../packages/domain/ports.js";

/** AES-256-GCM sealing under a data key, and a peppered HMAC for lookups (spec 10). Where the two keys come from decides `kind`. */
export class AesContactKeys implements ContactKeys {
  constructor(readonly kind: "FAKE" | "KMS", private readonly dek: Buffer, private readonly pepper: Buffer) {
    if (dek.length !== 32 || pepper.length < 16) throw new Error("Invalid contact vault keys");
  }
  async seal(plain: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.dek, iv);
    const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return "v1." + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
  }
  async open(sealed: string) {
    const raw = Buffer.from(sealed.replace(/^v1\./, ""), "base64url");
    try {
      const decipher = createDecipheriv("aes-256-gcm", this.dek, raw.subarray(0, 12));
      decipher.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    } catch { throw new LiRAError(500, "CONTACT_VAULT_INTEGRITY"); }
  }
  async lookup(normalized: string) {
    return createHmac("sha256", this.pepper).update(normalized).digest("hex");
  }
}

/** EMULATOR/CI stand-in for Cloud KMS + Secret Manager: both keys are derived from one local secret. */
export class LocalContactKeys extends AesContactKeys {
  constructor(secret: string) {
    super("FAKE", Buffer.from(hkdfSync("sha256", secret, "lira-contact-vault", "dek-v1", 32)), Buffer.from(hkdfSync("sha256", secret, "lira-contact-vault", "pepper-v1", 32)));
  }
}
