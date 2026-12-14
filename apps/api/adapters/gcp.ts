import { createHash, randomBytes, randomUUID } from "node:crypto";
import { LiRAError } from "../../../packages/contracts/errors.js";
import type { ContactKeys, LogSigner, TaskQueue } from "../../../packages/domain/ports.js";
import { AesContactKeys } from "./keys.js";
import type { Store, Transaction } from "../../../packages/firebase/store.js";

// These adapters talk to Google Cloud through small structural interfaces, so they compile and test without the SDK.
// main.ts passes the real `@google-cloud/kms` and `@google-cloud/tasks` clients, which already have these shapes.
// shortcut: not yet run against a real project; first staging deploy must exercise each one (docs/RUNBOOK.md).

export interface KmsClient {
  asymmetricSign(request: { name: string; digest: { sha256: Buffer } }): Promise<[{ signature?: Uint8Array | string | null }]>;
  getPublicKey(request: { name: string }): Promise<[{ pem?: string | null }]>;
  encrypt(request: { name: string; plaintext: Buffer }): Promise<[{ ciphertext?: Uint8Array | string | null }]>;
  decrypt(request: { name: string; ciphertext: Buffer }): Promise<[{ plaintext?: Uint8Array | string | null }]>;
}
const bytes = (value: Uint8Array | string | null | undefined, what: string) => {
  if (!value) throw new LiRAError(503, what);
  return Buffer.from(value as Uint8Array);
};

/** Cloud KMS asymmetric EC P-256 / SHA-256 key: operators and developers cannot sign leaves (PRD 7.2). */
export class KmsLogSigner implements LogSigner {
  readonly kind = "KMS" as const;
  private constructor(private readonly client: KmsClient, private readonly versionName: string, private readonly pem: string) {}
  static async create(client: KmsClient, cryptoKeyVersionName: string) {
    const [key] = await client.getPublicKey({ name: cryptoKeyVersionName });
    if (!key.pem) throw new Error("Cloud KMS returned no public key");
    return new KmsLogSigner(client, cryptoKeyVersionName, key.pem);
  }
  get keyVersion() { return this.versionName.split("/cryptoKeyVersions/")[1] ? "kms-" + this.versionName.split("/cryptoKeyVersions/")[1] : "kms"; }
  async sign(message: string) {
    const [out] = await this.client.asymmetricSign({ name: this.versionName, digest: { sha256: createHash("sha256").update(message).digest() } });
    return bytes(out.signature, "KMS_SIGN_FAILED").toString("base64");
  }
  publicKeyPem() { return this.pem; }
}

/**
 * Envelope keys: a random 32-byte data key is wrapped once by Cloud KMS and kept as a secret; at startup KMS unwraps it.
 * The pepper comes from Secret Manager (delivered to Cloud Run as an env secret). Sealing then never leaves the process.
 */
export async function kmsContactKeys(client: KmsClient, keyName: string, wrappedDek: string, pepper: string): Promise<ContactKeys> {
  const [out] = await client.decrypt({ name: keyName, ciphertext: Buffer.from(wrappedDek, "base64") });
  return new AesContactKeys("KMS", bytes(out.plaintext, "KMS_UNWRAP_FAILED"), Buffer.from(pepper, "utf8"));
}
/** One-time setup: make a data key and the wrapped copy to store as the `contact-dek-wrapped` secret. */
export async function wrapNewDek(client: KmsClient, keyName: string) {
  const dek = randomBytes(32);
  const [out] = await client.encrypt({ name: keyName, plaintext: dek });
  return bytes(out.ciphertext, "KMS_WRAP_FAILED").toString("base64");
}

export interface TasksClient {
  createTask(request: { parent: string; task: { name?: string; httpRequest: { httpMethod: "POST"; url: string; headers: Record<string, string>; body: string };
    scheduleTime?: { seconds: number } } }): Promise<unknown>;
}
/** Cloud Tasks: each ladder step or callback becomes an HTTP task back to this service's internal route. */
export class CloudTasksQueue implements TaskQueue {
  readonly kind = "CLOUD_TASKS" as const;
  constructor(private readonly client: TasksClient, private readonly queue: string, private readonly serviceUrl: string, private readonly webhookToken: string) {
    if (!/^https:\/\//.test(serviceUrl)) throw new Error("Cloud Tasks target must be an https URL");
  }
  async enqueue(task: Parameters<TaskQueue["enqueue"]>[0]) {
    await this.send(task);
  }
  private async send(task: Parameters<TaskQueue["enqueue"]>[0], name?: string) {
    await this.client.createTask({ parent: this.queue, task: {
      ...(name ? { name: this.queue + "/tasks/" + name } : {}),
      httpRequest: { httpMethod: "POST", url: this.serviceUrl.replace(/\/$/, "") + "/v1/internal/tasks",
        headers: { "content-type": "application/json", "x-lira-webhook-token": this.webhookToken }, body: Buffer.from(JSON.stringify(task)).toString("base64") },
      scheduleTime: { seconds: Math.ceil(Date.parse(task.at) / 1000) } } });
  }
  /** Stage a uniquely named task alongside its case update. A retry uses the same Cloud Tasks name. */
  enqueueInTransaction(tx: Transaction, task: Parameters<TaskQueue["enqueue"]>[0]) {
    const id = randomUUID();
    tx.create("outreachTaskOutbox/" + id, { id, task });
  }
  /** Safe to run concurrently and after restart. A duplicate Cloud Tasks name is already delivered. */
  async flush(store: Store) {
    let after: [string, string] | undefined;
    for (;;) {
      const rows = await store.list<{ id: string; task: Parameters<TaskQueue["enqueue"]>[0] }>("outreachTaskOutbox", { limit: 100, ...(after ? { after } : {}) });
      for (const row of rows) {
        try { await this.send(row.task, row.id); }
        catch (error) {
          if ((error as { code?: number }).code !== 6) continue;
        }
        await store.transaction(async tx => { if (await tx.get("outreachTaskOutbox/" + row.id)) tx.remove("outreachTaskOutbox/" + row.id); });
      }
      if (rows.length < 100) return;
      const last = rows.at(-1)!;
      after = [last.id, last.id];
    }
  }
}
