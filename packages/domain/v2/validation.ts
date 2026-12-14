/** Geometry uses synthetic planar metres. Never interpret these coordinates as surveyed legal boundaries. */
export type Point = readonly [number, number];
export function polygonArea(points: Point[]) {
  if (points.length < 4 || points.some(point => point.some(value => !Number.isFinite(value)))) throw new Error("INVALID_POLYGON");
  if (points[0]![0] !== points.at(-1)![0] || points[0]![1] !== points.at(-1)![1]) throw new Error("UNCLOSED_POLYGON");
  return Math.abs(points.slice(0, -1).reduce((area, point, i) => area + point[0] * points[i + 1]![1] - points[i + 1]![0] * point[1], 0)) / 2;
}

/** Rectangle overlap for synthetic parcel fixtures with planar metre coordinates. */
export function rectangleOverlap(a: Point[], b: Point[]) {
  const bounds = (ring: Point[]) => {
    polygonArea(ring);
    if (ring.length !== 5) throw new Error("RECTANGLE_REQUIRED");
    for (let i = 0; i < 4; i++) if (ring[i]![0] !== ring[i + 1]![0] && ring[i]![1] !== ring[i + 1]![1]) throw new Error("AXIS_ALIGNED_RECTANGLE_REQUIRED");
    const xs = [...new Set(ring.map(point => point[0]))].sort((x, y) => x - y), ys = [...new Set(ring.map(point => point[1]))].sort((x, y) => x - y);
    if (xs.length !== 2 || ys.length !== 2 || polygonArea(ring) !== (xs[1]! - xs[0]!) * (ys[1]! - ys[0]!)) throw new Error("INVALID_RECTANGLE");
    return { minX: xs[0]!, maxX: xs[1]!, minY: ys[0]!, maxY: ys[1]! };
  };
  const left = bounds(a), right = bounds(b);
  const overlapSquareMetres = Math.max(0, Math.min(left.maxX, right.maxX) - Math.max(left.minX, right.minX)) * Math.max(0, Math.min(left.maxY, right.maxY) - Math.max(left.minY, right.minY));
  return { overlapSquareMetres, overlaps: overlapSquareMetres > 0, coordinateSystem: "SYNTHETIC_PLANAR_METRES" as const };
}
/** Interval and percentage errors on independent held-out observations. */
export function valuationBacktest(rows: { observed: number; predicted: number; lower: number; upper: number }[]) {
  if (!rows.length || rows.some(row => !Object.values(row).every(Number.isFinite) || row.observed <= 0 || row.lower > row.upper)) throw new Error("INVALID_BACKTEST");
  const errors = rows.map(row => Math.abs(row.predicted - row.observed) / row.observed).sort((a, b) => a - b);
  return { count: rows.length, medianAbsolutePercentageError: (errors[Math.floor((errors.length - 1) / 2)]! + errors[Math.floor(errors.length / 2)]!) / 2,
    intervalCoverage: rows.filter(row => row.observed >= row.lower && row.observed <= row.upper).length / rows.length };
}
/** Conservative entity matching retains punctuation distinctions in parcel identifiers. */
export function matchEntity(left: { parcel: string; token?: string }, right: { parcel: string; token?: string }) {
  const normalize = (value: string) => value.normalize("NFC").trim().toLocaleLowerCase("en-IN").replace(/\s+/g, " ");
  return { parcelMatch: normalize(left.parcel) === normalize(right.parcel), personMatch: Boolean(left.token && right.token && left.token === right.token),
    assurance: "STRUCTURED_MATCH_ONLY" as const };
}

/** Split-conformal absolute residual interval. Calibration observations must be separate from fitting and evaluation. */
export function calibrateInterval(residuals: number[], alpha = 0.1) {
  if (residuals.length < 10 || alpha <= 0 || alpha >= 1 || residuals.some(value => !Number.isFinite(value) || value < 0)) throw new Error("INVALID_CALIBRATION");
  const sorted = [...residuals].sort((a, b) => a - b);
  const rank = Math.ceil((sorted.length + 1) * (1 - alpha));
  if (rank > sorted.length) throw new Error("CALIBRATION_SAMPLE_TOO_SMALL");
  return { radius: sorted[rank - 1]!, alpha, sampleCount: sorted.length };
}
