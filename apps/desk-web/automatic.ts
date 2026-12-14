/** One active pass per process. Durable queue leases arbitrate between replicas. */
export function automaticProcessor(work: () => Promise<void>, onError: () => void, intervalMs = 30_000) {
  let active = false, stopped = false;
  const tick = async () => {
    if (active || stopped) return;
    active = true;
    try { await work(); } catch { onError(); } finally { active = false; }
  };
  const timer = setInterval(() => { void tick(); }, intervalMs);
  timer.unref();
  return { tick, stop() { stopped = true; clearInterval(timer); } };
}
