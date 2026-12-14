import assert from "node:assert/strict";
import { loadConfig } from "../apps/api/config.js";
const config = loadConfig({ LIRA_MODE: "HOSTED_FIXTURE", FIREBASE_PROJECT_ID: "lira-synthetic-check", LIRA_APPROVED_PROJECT_ID: "lira-synthetic-check",
  LIRA_CURSOR_SECRET: "synthetic-config-validation-only-00000000000000", LIRA_HOST_ALLOWLIST: "example.onrender.com,lirabharat.xyz,www.lirabharat.xyz",
  LIRA_ORIGIN_ALLOWLIST: "https://example.onrender.com,https://lirabharat.xyz,https://www.lirabharat.xyz", ENABLE_RAW_UPLOADS: "false", LIRA_AI_SYNTHETIC_LIVE: "false" });
assert.equal(config.mode, "HOSTED_FIXTURE");
assert(config.hosts.includes("lirabharat.xyz"));
assert.equal(config.raw, false);
assert.equal(config.twilio, undefined);
assert.equal(config.bolna, undefined);
console.log("PASS domain environment shape, fixture-only uploads and no live outreach providers. This does not verify DNS or cloud credentials.");
