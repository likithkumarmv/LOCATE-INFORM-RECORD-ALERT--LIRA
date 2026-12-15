/** Clamp a user-drawn rectangle to the rendered image; reject empty or tiny selections. */
export function boundedCrop(start: readonly [number, number], end: readonly [number, number], width: number, height: number) {
  if (![...start, ...end, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
  const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));
  const x = Math.floor(clamp(Math.min(start[0], end[0]), width));
  const y = Math.floor(clamp(Math.min(start[1], end[1]), height));
  const right = Math.ceil(clamp(Math.max(start[0], end[0]), width));
  const bottom = Math.ceil(clamp(Math.max(start[1], end[1]), height));
  return right - x >= 5 && bottom - y >= 5 ? { x, y, width: right - x, height: bottom - y } : null;
}
