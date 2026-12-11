import { deleteApp } from "firebase-admin/app";
import { LocalExtractor } from "../../packages/evidence/importer.js";
import { ProcessExtractor } from "../../packages/evidence/process.js";
import { firebaseServices } from "../../packages/firebase/admin.js";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { GeminiFixtureModel } from "./workers.js";
import { LyzrFixtureModel } from "./lyzr.js";
import { assertProductionAdapters, liveAdapters } from "./live.js";
import { LocalContactKeys } from "./adapters/keys.js";
import { LocalLogSigner } from "./adapters/signer.js";
import { MemoryTaskQueue } from "./adapters/tasks.js";

try {
  const config = loadConfig();
  const firebase = firebaseServices(config.projectId, config.mode === "EMULATOR");
  if (config.raw) await new LocalExtractor().cleanup();
  const extractor = new ProcessExtractor();
  const model = config.lyzr ? new LyzrFixtureModel(config.lyzr.apiKey, config.lyzr.agentId, config.lyzr.callLimit) :
    config.gemini ? new GeminiFixtureModel(config.geminiKey!, config.geminiModel!) : undefined;
  const live = await liveAdapters(config);
  const keys = live.keys ?? new LocalContactKeys(config.cursorSecret);
  const signer = live.signer ?? new LocalLogSigner();
  const tasks = live.tasks ?? new MemoryTaskQueue();
  assertProductionAdapters(config, { keys, signer, tasks });
  const api = await buildApp({ config, store: firebase.store, auth: firebase.tokenAuth, extractor, model, keys, signer, tasks,
    ...(live.payments ? { payments: live.payments } : {}), backupSecret: process.env.LIRA_BACKUP_SECRET, log: true });
  const close = async () => {
    try { await api.close(); await deleteApp(firebase.app); }
    catch { process.exitCode = 1; }
  };
  process.once("SIGINT", () => { void close(); });
  process.once("SIGTERM", () => { void close(); });
  await api.listen({ host: config.host, port: config.port });
} catch (error) {
  const message = error instanceof Error && /^(Invalid|Unexpected|Emulator requires|Cloud profile|Desk accepts|Hosted mode|Authorized desk|Live connectors|Gemini requires|Lyzr requires|Live provider)/.test(error.message) ? error.message : ((error as NodeJS.ErrnoException).code === "EADDRINUSE" ? "API port already in use" : "API startup failed");
  process.stderr.write(message + "\n");
  process.exitCode = 1;
}

