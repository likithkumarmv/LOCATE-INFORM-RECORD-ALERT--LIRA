/** Records every Kannada line of the call once, so live calls need no further speech credit. Run: node --env-file=.env --import tsx scripts/generate-sarvam-audio.ts */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { callScript, clips } from "../apps/api/adapters/telephony/callScript.js";

const key = process.env.LIRA_SARVAM_API_KEY;
if (!key) throw new Error("LIRA_SARVAM_API_KEY is not set");
mkdirSync("apps/desk-web/audio", { recursive: true });
for (const text of clips(callScript.kn)) {
  const file = "apps/desk-web/audio/" + createHash("sha256").update("kn|" + text).digest("hex").slice(0, 32) + ".wav";
  if (existsSync(file)) continue;
  const response = await fetch("https://api.sarvam.ai/text-to-speech", { method: "POST", headers: { "api-subscription-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text, language_code: "kn-IN", model: process.env.LIRA_SARVAM_MODEL ?? "bulbul:v3", speech_sample_rate: 8000 }) });
  const audio = (await response.json() as { audios?: string[] }).audios?.[0];
  if (!response.ok || !audio) throw new Error("Sarvam refused a line (status " + response.status + ")");
  writeFileSync(file, Buffer.from(audio, "base64"));
  console.log("saved", file);
}
