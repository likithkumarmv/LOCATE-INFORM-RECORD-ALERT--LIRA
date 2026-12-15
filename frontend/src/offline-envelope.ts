/** Encrypt case drafts at rest with a passphrase and bind them to their storage slot. */
export interface OfflineEnvelope { version: 1; salt: number[]; iv: number[]; ciphertext: number[] }
const encoder = new TextEncoder();
async function keyFor(passphrase: string, salt: Uint8Array) {
  if (passphrase.length < 12) throw new Error("PASSPHRASE_TOO_SHORT");
  const base = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations: 310000 }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encryptDraft(data: unknown, passphrase: string, owner: string): Promise<OfflineEnvelope> {
  if (!owner) throw new Error("OWNER_REQUIRED");
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const serialized = JSON.stringify(data);
  if (serialized === undefined || encoder.encode(serialized).length > 1024 * 1024) throw new Error("INVALID_DRAFT");
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(owner) }, await keyFor(passphrase, salt), encoder.encode(serialized));
  return { version: 1, salt: Array.from(salt), iv: Array.from(iv), ciphertext: Array.from(new Uint8Array(ciphertext)) };
}
export async function decryptDraft(envelope: OfflineEnvelope, passphrase: string, owner: string): Promise<unknown> {
  if (!owner || envelope.version !== 1 || envelope.salt.length !== 16 || envelope.iv.length !== 12 || envelope.ciphertext.length > 1024 * 1024 + 16) throw new Error("INVALID_ENVELOPE");
  const salt = new Uint8Array(envelope.salt), iv = new Uint8Array(envelope.iv);
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(owner) }, await keyFor(passphrase, salt), new Uint8Array(envelope.ciphertext));
  return JSON.parse(new TextDecoder().decode(clear)) as unknown;
}
