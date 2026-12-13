import { createECDH, createHmac, createPrivateKey, createPublicKey, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import type { LogSigner } from "../../../packages/domain/ports.js";

/** EMULATOR/CI stand-in for the Cloud KMS log-signing key: an in-memory EC P-256 key per process. */
export class LocalLogSigner implements LogSigner {
  readonly kind = "FAKE" as const;
  readonly keyVersion = "local-p256-1";
  private readonly keys: { privateKey: KeyObject; publicKey: KeyObject };
  constructor(seed?: string) {
    if (!seed) { this.keys = generateKeyPairSync("ec", { namedCurve: "P-256" }); return; }
    const d = createHmac("sha256", seed).update("lira-log-signer-v1").digest(), point = createECDH("prime256v1");
    point.setPrivateKey(d);
    const at = point.getPublicKey(), part = (value: Buffer) => value.toString("base64url");
    const privateKey = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: part(d), x: part(at.subarray(1, 33)), y: part(at.subarray(33)) } });
    this.keys = { privateKey, publicKey: createPublicKey(privateKey) };
  }
  async sign(message: string) { return sign("sha256", Buffer.from(message), this.keys.privateKey).toString("base64"); }
  publicKeyPem() { return this.keys.publicKey.export({ type: "spki", format: "pem" }).toString(); }
}
