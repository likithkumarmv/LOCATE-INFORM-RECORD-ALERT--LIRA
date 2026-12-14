/** What nearby land actually sold for, from registered deeds staff have seen. Nobody types a ratio or a count. */
export interface Sale { deedRef: string; date: string; acres: number; guntas: number; priceInr: number; related: boolean; village?: string; landClass?: "DRY" | "WET" | "GARDEN"; source?: string }

const threeYears = 3 * 365 * 86_400_000;

export function saleEvidence(sales: Sale[], guidancePerAcreInr: number, now: string, subject?: { village?: string; landClass: Sale["landClass"] }) {
  const seen = new Set<string>();
  const reasons: Record<string, number> = {};
  const decisions: { index: number; reason: string }[] = [];
  const reject = (index: number, reason: string) => { decisions.push({ index, reason }); reasons[reason] = (reasons[reason] ?? 0) + 1; return []; };
  const normalized = (value: string) => value.trim().toLocaleLowerCase("en-IN").replace(/\s+/g, " ");
  const used = sales.flatMap((sale, index) => {
    const ref = sale.deedRef.toUpperCase().replace(/[^A-Z0-9]/g, ""), age = Date.parse(now) - Date.parse(sale.date), area = sale.acres + sale.guntas / 40;
    if (sale.related) return reject(index, "RELATED_PARTY");
    if (!ref || seen.has(ref)) return reject(index, "DUPLICATE_OR_MISSING_DEED");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sale.date) || !Number.isFinite(age) || new Date(sale.date).toISOString().slice(0, 10) !== sale.date || age < 0 || age > threeYears) return reject(index, "SALE_DATE_OUTSIDE_WINDOW");
    if (area <= 0 || sale.priceInr <= 0) return reject(index, "INVALID_SALE");
    if (subject && (!sale.source?.trim() || !sale.village?.trim() || !sale.landClass)) return reject(index, "PROVENANCE_MISSING");
    if (subject && !subject.village?.trim()) return reject(index, "PARCEL_VILLAGE_MISSING");
    if (subject && normalized(sale.village!) !== normalized(subject.village!)) return reject(index, "VILLAGE_UNMATCHED");
    if (subject && sale.landClass !== subject.landClass) return reject(index, "LAND_CLASS_UNMATCHED");
    seen.add(ref);
    decisions.push({ index, reason: "SALE_INCLUDED" });
    return [{ date: sale.date, rate: sale.priceInr / area }];
  });
  const rates = used.map(sale => sale.rate).sort((a, b) => a - b), dates = used.map(sale => sale.date).sort();
  const median = rates.length ? (rates[Math.floor((rates.length - 1) / 2)]! + rates[Math.floor(rates.length / 2)]!) / 2 : null;
  // Prices that differ by more than half the middle price say nothing reliable about this plot.
  const scattered = median !== null && rates.length > 1 && (rates.at(-1)! - rates[0]!) * 2 > median;
  return {
    used: used.length, ignored: sales.length - used.length, excludedReasons: reasons, decisions, scattered, medianPerAcreInr: median === null ? null : Math.round(median),
    from: dates[0] ?? null, to: dates.at(-1) ?? null,
    ratio: median === null || scattered ? null : +(median / guidancePerAcreInr).toFixed(4), count: scattered ? 0 : used.length,
  };
}
