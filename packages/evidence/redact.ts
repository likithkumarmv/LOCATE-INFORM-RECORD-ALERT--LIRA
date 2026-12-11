import sharp from "sharp";

// Verhoeff checksum tables: Aadhaar numbers carry one, so a random 12-digit run (a parcel, a phone with prefix) is left alone.
const d = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],
  [5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const p = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],
  [4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export function verhoeff(digits: string) {
  let c = 0;
  [...digits].reverse().forEach((ch, i) => { c = d[c]![p[i % 8]![Number(ch)]!]!; });
  return c === 0;
}
// 12 digits, optionally in groups of four, first digit 2-9 (UIDAI rule), not part of a longer digit run.
const pattern = /(?<!\d)([2-9]\d{3})([ -]?)(\d{4})\2(\d{4})(?!\d)/g;

/** V11: replace any valid Aadhaar number with XXXXXXXX + last four before text is stored. */
export function maskAadhaar(text: string) {
  return text.replace(pattern, (whole, a: string, _sep: string, b: string, c: string) => verhoeff(a + b + c) ? "XXXXXXXX" + c : whole);
}
export const hasAadhaar = (text: string) => maskAadhaar(text) !== text;

export interface Box { left: number; top: number; width: number; height: number }
/**
 * Draws opaque black boxes over the given regions (OCR word boxes that matched, or thumbprint areas an operator marked).
 * shortcut: boxes come from the caller; automatic thumbprint detection is not implemented, and the UI must say so.
 */
export async function blackOut(image: Buffer, boxes: Box[]) {
  const info = await sharp(image).metadata();
  const clamp = (box: Box) => ({ left: Math.max(0, Math.floor(box.left)), top: Math.max(0, Math.floor(box.top)),
    width: Math.min(Math.ceil(box.width), (info.width ?? 0) - Math.max(0, Math.floor(box.left))), height: Math.min(Math.ceil(box.height), (info.height ?? 0) - Math.max(0, Math.floor(box.top))) });
  const overlays = await Promise.all(boxes.map(clamp).filter(box => box.width > 0 && box.height > 0).map(async box => ({
    input: await sharp({ create: { width: box.width, height: box.height, channels: 3, background: "#000000" } }).png().toBuffer(), left: box.left, top: box.top })));
  return sharp(image).composite(overlays).png().toBuffer();
}
