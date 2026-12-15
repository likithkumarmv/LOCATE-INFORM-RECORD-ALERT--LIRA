// Called by an external scheduler. This endpoint only generates billing records.
const base = process.env.LIRA_PUBLIC_URL;
const secret = process.env.LIRA_CRON_SECRET;
if (!base || !secret) throw new Error("LIRA_PUBLIC_URL and LIRA_CRON_SECRET are required");
const url = new URL("/v1/internal/cron/billing", base);
if (url.protocol !== "https:" || url.username || url.password) throw new Error("A public HTTPS service URL is required");
const response = await fetch(url, {
  method: "POST", redirect: "error", signal: AbortSignal.timeout(120000),
  headers: { "x-cron-secret": secret },
});
if (!response.ok) throw new Error("Scheduled billing tick failed with HTTP " + response.status);
const result = await response.json();
if (!result?.billing?.ok || !Number.isInteger(result.billing.size)) throw new Error("Scheduled billing result was invalid");
console.log(JSON.stringify({ billingInvoicesCreated: result.billing.size }));
