/** Reads fixed sentences from the screens aloud in a real Kannada voice. It speaks no typed or case text, so it costs a known, small amount. */
import { hidden, LiRAError } from "../../packages/contracts/errors.js";
import { more } from "../../frontend/src/i18n-v2.js";

const speakable = /^(rtc\d+|chk\w+|route\w+|cost\w+|rec[A-Z]\w+|paper\w+|mh\w+|learnIntro)$/;

export class Speak {
  // shortcut: clips are kept in memory, so each sentence is paid for once per server run; write them to disk if restarts get costly.
  private readonly clips = new Map<string, Buffer>();
  constructor(private readonly key: string | undefined, private readonly request: typeof fetch = fetch) {}

  async audio(lang: string, name: string) {
    const words = speakable.test(name) && Object.hasOwn(more, name) ? more[name] : undefined;
    if (!words || (lang !== "kn" && lang !== "en") || !this.key) throw hidden();
    const id = lang + "|" + name, saved = this.clips.get(id);
    if (saved) return saved;
    const response = await this.request("https://api.sarvam.ai/text-to-speech", { method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { "api-subscription-key": this.key, "content-type": "application/json" },
      body: JSON.stringify({ text: words[lang === "kn" ? 1 : 0], language_code: lang + "-IN", model: "bulbul:v3" }) }).catch(() => undefined);
    const audio = response?.ok ? ((await response.json()) as { audios?: string[] }).audios?.[0] : undefined;
    if (!audio) throw new LiRAError(503, "VOICE_UNAVAILABLE");
    const clip = Buffer.from(audio, "base64");
    this.clips.set(id, clip);
    return clip;
  }
}
