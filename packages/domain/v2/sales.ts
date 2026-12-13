/** What nearby land actually sold for, from registered deeds staff have seen. Nobody types a ratio or a count. */
export interface Sale { deedRef: string; date: string; acres: number; guntas: number; priceInr: number; related: boolean }

const threeYears = 3 * 365 * 86_400_000;

export function saleEvidence(sales: Sale[], guidancePerAcreInr: number, now: string) {
  const seen = new Set<string>();
  const used = sales.flatMap(sale => {
    const ref = sale.deedRef.toUpperCase().replace(/[^A-Z0-9]/g, ""), age = Date.parse(now) - Date.parse(sale.date), area = sale.acres + sale.guntas / 40;
    // A sale inside one family is not a market price; an old, future, repeated or empty entry proves nothing.
    if (sale.related || !ref || seen.has(ref) || !(age >= 0 && age <= threeYears) || area <= 0 || sale.priceInr <= 0) return [];
    seen.add(ref);
    return [{ date: sale.date, rate: sale.priceInr / area }];
  });
  const rates = used.map(sale => sale.rate).sort((a, b) => a - b), dates = used.map(sale => sale.date).sort();
  const median = rates.length ? (rates[Math.floor((rates.length - 1) / 2)]! + rates[Math.floor(rates.length / 2)]!) / 2 : null;
  // Prices that differ by more than half the middle price say nothing reliable about this plot.
  const scattered = median !== null && rates.length > 1 && (rates.at(-1)! - rates[0]!) * 2 > median;
  return {
    used: used.length, ignored: sales.length - used.length, scattered, medianPerAcreInr: median === null ? null : Math.round(median),
    from: dates[0] ?? null, to: dates.at(-1) ?? null,
    ratio: median === null || scattered ? null : +(median / guidancePerAcreInr).toFixed(4), count: scattered ? 0 : used.length,
  };
}
