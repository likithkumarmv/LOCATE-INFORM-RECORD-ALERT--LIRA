const address = process.env.LIRA_PUBLIC_URL;
if (!address || !/^https:\/\//.test(address)) {
  console.error("FAIL: LIRA_PUBLIC_URL must be a public HTTPS URL");
  process.exitCode = 1;
} else {
  try {
    const response = await fetch(new URL("/v1/health/live", address), { redirect: "error", signal: AbortSignal.timeout(10_000) });
    const contentType = response.headers.get("content-type") ?? "";
    const value = contentType.includes("application/json") ? await response.json().catch(() => null) : null;
    const ready = response.ok && (value?.status === "ok" || value?.status === "UP");
    console.log(JSON.stringify({ reachable: ready, status: response.status, contentType, endpoint: "/v1/health/live" }));
    if (!ready) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ reachable: false, error: error?.cause?.code ?? error?.name ?? "NETWORK_FAILURE" }));
    process.exitCode = 1;
  }
}
