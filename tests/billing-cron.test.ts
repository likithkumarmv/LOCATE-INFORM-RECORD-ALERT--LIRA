import { test } from "node:test";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("billing scheduler sends its secret only to the HTTPS billing endpoint", () => {
  const moduleUrl = pathToFileURL(resolve("scripts/run-billing-cron.mjs")).href;
  const script = `
    process.env.LIRA_PUBLIC_URL = "https://desk.example";
    process.env.LIRA_CRON_SECRET = "test-secret";
    globalThis.fetch = async (url, options) => {
      if (String(url) !== "https://desk.example/v1/internal/cron/billing" || options.headers["x-cron-secret"] !== "test-secret") throw new Error("wrong request");
      return new Response(JSON.stringify({ billing: { ok: true, size: 2 } }), { status: 200 });
    };
    await import(${JSON.stringify(moduleUrl)});
  `;
  const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
  assert.match(output, /"billingInvoicesCreated":2/);
  assert.doesNotMatch(output, /test-secret/);
});
