import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const mode = process.argv[2];
const env = { ...process.env };
if (env.GCLOUD_PROJECT === "demo-lira") delete env.GCLOUD_PROJECT;
if (env.GOOGLE_CLOUD_PROJECT === "demo-lira") delete env.GOOGLE_CLOUD_PROJECT;
delete env.FIREBASE_CONFIG;
if (env.FIREBASE_PROJECT_ID !== "demo-lira" || !env.FIRESTORE_EMULATOR_HOST || !env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error("Local emulators required");
const child = (args, output = "inherit") => spawn(process.execPath, ["--import", "tsx", ...args], { env, stdio: output, windowsHide: true });
const run = (...args) => new Promise((resolve, reject) => {
  const result = child(args);
  result.once("error", reject);
  result.once("exit", code => code === 0 ? resolve() : reject(new Error(args.join(" ") + " failed with " + code)));
});

let api;
try {
  // The staff app starts with an empty case list; the tests keep the sample cases.
  if (mode === "web") env.LIRA_SEED_CASES = "false";
  if (mode !== "replay") await run("fixtures/seed.ts", "--seed");
  if (mode === "web") await run("apps/desk-web/server.ts");
  if (mode === "rules") await run("--test", "tests/rules.test.ts");
  if (mode === "integration") await run("--test", "tests/integration.test.ts");
  if (mode === "e2e" || mode === "demo" || mode === "replay") {
    env.LIRA_PORT = env.LIRA_PORT || "4312";
    env.LIRA_API_URL = "http://127.0.0.1:" + env.LIRA_PORT;
    api = child(["apps/api/main.ts"], ["ignore", process.env.LIRA_SHOW_REQUEST_LOGS ? "inherit" : "ignore", "inherit"]);
    let ready = false;
    const readinessDeadline = Date.now() + 30_000;
    while (Date.now() < readinessDeadline) {
      if (api.exitCode !== null || api.signalCode !== null) throw new Error("API exited before ready");
      const response = await fetch(env.LIRA_API_URL + "/v1/health/ready", { signal: AbortSignal.timeout(1500) }).catch(() => undefined);
      if (response?.ok) { ready = true; break; }
      await delay(250);
    }
    if (!ready) throw new Error("API did not report readiness");
    if (mode === "demo") await run("apps/desk-cli/main.ts", "demo", "artifacts/demo");
    else if (mode === "replay") {
      const ref = JSON.parse(await readFile("artifacts/demo/reference.json", "utf8"));
      await run("apps/desk-cli/main.ts", "--demo", "replay", ref.sandboxCaseId, ref.actionId, ref.receiptKey, "artifacts/demo/reference.json");
    } else await run("--test", "tests/e2e.test.ts");
  }
} finally {
  if (api && api.exitCode === null) {
    const exited = new Promise(resolve => api.once("exit", resolve));
    api.kill();
    await exited;
  }
}

