import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";

const mode = process.argv[2];
if (!["rules", "integration", "e2e", "demo", "seed", "replay", "web"].includes(mode)) throw new Error("Unknown emulator command");
if (process.env.LIRA_MODE && process.env.LIRA_MODE !== "EMULATOR" ||
    [process.env.FIREBASE_PROJECT_ID, process.env.GCLOUD_PROJECT, process.env.GOOGLE_CLOUD_PROJECT].some(project => project && project !== "demo-lira") ||
    [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST].some(host => host && !/^127\.0\.0\.1:[1-9]\d{0,4}$/.test(host)) ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIRESTORE_HOST) throw new Error("Emulator verification requires local demo-lira");
const env = { ...process.env, CI: "true", FIREBASE_CLI_DISABLE_UPDATE_CHECK: "true", FIREBASE_PROJECT_ID: "demo-lira", LIRA_MODE: "EMULATOR",
  ENABLE_GEMINI_FIXTURES: "false", ENABLE_LYZR_FIXTURES: "false", ENABLE_REAL_CONNECTORS: "false", ENABLE_PAID_INTEGRATIONS: "false",
  ENABLE_RAW_UPLOADS: "true", ENABLE_REPORT_RELEASE: "true", ENABLE_VALUATION_NUMBERS: "true", ENABLE_SANDBOX: "true",
  LIRA_HOST: "127.0.0.1", LIRA_CURSOR_SECRET: "emulator-test-only-fixed-cursor-secret-v1" };
const state = "artifacts/" + (mode === "seed" ? "seed-state" : "demo-state");
const manifest = state + "/firebase-export-metadata.json";
const args = ["node_modules/firebase-tools/lib/bin/firebase.js", "emulators:exec", "--only", "auth,firestore", "--project", "demo-lira"];
if (mode === "demo" || mode === "seed") {
  mkdirSync("artifacts", { recursive: true });
  args.push("--export-on-exit", state);
}
if (mode === "replay") {
  if (!existsSync(manifest)) throw new Error("Run npm run demo:all to create the replay snapshot");
  args.push("--import", state);
}
args.push("node scripts/scenario.mjs " + mode);
const child = spawn(process.execPath, args, { env, stdio: "inherit", windowsHide: true });
child.on("error", () => { process.exitCode = 1; });
child.on("exit", code => {
  process.exitCode = code ?? 1;
  if (!process.exitCode && ["demo", "seed"].includes(mode) && !existsSync(manifest)) {
    console.error("Emulator export did not create a replay manifest");
    process.exitCode = 1;
  }
});

