import { LiRAError } from "../../../packages/contracts/errors.js";
import { maskAadhaar } from "../../../packages/evidence/redact.js";

export interface OcrSettings { apiKey: string; model: string }
/** Every 12-digit run is masked, not only ones that pass the Aadhaar checksum: OCR misreads digits. */
export const guardText = (text: string) => maskAadhaar(text).replace(/\b\d{4}[\s-]?\d{4}[\s-]?(\d{4})\b/g, "XXXX XXXX $1");

/** Reads the text of an already masked image with Gemini. Nothing is stored; fictional data modes only (config). */
export async function ocrImage(settings: OcrSettings | undefined, image: { base64: string; mime: string }, request: typeof fetch = fetch) {
  if (!settings) return { provider: "MOCK_PRACTICE" as const, text: "" };
  const response = await request("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(settings.model) + ":generateContent", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(30_000), headers: { "content-type": "application/json", "x-goog-api-key": settings.apiKey },
    body: JSON.stringify({ contents: [{ parts: [{ text: "Transcribe the text in this land or family record exactly, keeping Kannada script. Do not add anything." },
      { inline_data: { mime_type: image.mime, data: image.base64 } }] }] }) });
  if (!response.ok) { await response.body?.cancel(); throw new LiRAError(503, "OCR_UNAVAILABLE"); }
  const body = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return { provider: "GEMINI_VISION_FREE" as const, text: guardText((body.candidates?.[0]?.content?.parts ?? []).map(part => part.text ?? "").join("")).slice(0, 8000) };
}
