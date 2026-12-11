import { realData, type Config } from "./config.js";
import type { ContactKeys, LogSigner, PaymentsPort, TaskQueue } from "../../packages/domain/ports.js";
import { CloudTasksQueue, KmsLogSigner, kmsContactKeys, type KmsClient, type TasksClient } from "./adapters/gcp.js";
import { RazorpayPayments } from "./adapters/payments.js";

export interface LiveAdapters { keys?: ContactKeys; signer?: LogSigner; tasks?: TaskQueue; payments?: PaymentsPort }

// The Google client libraries are loaded by name so the repo builds and tests without them. Staging installs them
// (npm install @google-cloud/kms @google-cloud/tasks); until then a hosted start fails with a plain message.
async function google<T>(name: string, exportName: string): Promise<new () => T> {
  try { return (await import(name))[exportName] as new () => T; }
  catch { throw new Error("Live provider gate not met: install " + name + " before starting in AUTHORIZED_DESK"); }
}

/** Builds the real adapters a config asks for. Nothing here runs in EMULATOR, HOSTED_FIXTURE or CI. */
export async function liveAdapters(config: Config, env: NodeJS.ProcessEnv = process.env): Promise<LiveAdapters> {
  const out: LiveAdapters = {};
  if (config.infra) {
    const kms = new (await google<KmsClient>("@google-cloud/kms", "KeyManagementServiceClient"))();
    out.signer = await KmsLogSigner.create(kms, config.infra.logSigningKey);
    out.keys = await kmsContactKeys(kms, config.infra.contactDekKey, env.LIRA_CONTACT_DEK_WRAPPED!, env.LIRA_SECRET_LOOKUP_PEPPER!);
    const tasks = new (await google<TasksClient>("@google-cloud/tasks", "CloudTasksClient"))();
    out.tasks = new CloudTasksQueue(tasks, config.infra.tasksQueue, config.infra.serviceUrl, config.webhookToken);
  }
  if (config.providers.payments === "RAZORPAY") out.payments = new RazorpayPayments(env.LIRA_RAZORPAY_KEY_ID!, env.LIRA_RAZORPAY_KEY_SECRET!);
  // Telephony (Exotel, Plivo) and voice (Sarvam) have no adapter yet: they need the provider's sandbox and DLT templates (see docs/RUNBOOK.md).
  if (config.providers.telephony !== "FAKE") throw new Error("Live provider gate not met: the " + config.providers.telephony + " adapter is not built in this release");
  if (config.providers.voice !== "FAKE") throw new Error("Live provider gate not met: the " + config.providers.voice + " adapter is not built in this release");
  return out;
}

/** Hosted AUTHORIZED_DESK must never run on stand-in keys, signer or queue. */
export function assertProductionAdapters(config: Config, adapters: { keys: ContactKeys; signer: LogSigner; tasks: TaskQueue }) {
  if (!realData(config.mode)) return;
  const fake = Object.entries({ keys: adapters.keys.kind, signer: adapters.signer.kind, tasks: adapters.tasks.kind }).filter(([, kind]) => kind === "FAKE").map(([name]) => name);
  if (fake.length) throw new Error("Live provider gate not met: stand-in " + fake.join(", ") + " refused in AUTHORIZED_DESK");
}
