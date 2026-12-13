/** Reads fixed sentences from the screens aloud in a real Kannada voice. It speaks no typed or case text, so it costs a known, small amount. */
import { hidden, LiRAError } from "../../packages/contracts/errors.js";
import { more } from "../../frontend/src/i18n-v2.js";
import { callLanguage, callScript, familyLine } from "./adapters/telephony/callScript.js";

const speakable = /^(rtc\d+|chk\w+|route\w+|cost\w+|rec[A-Z]\w+|paper\w+|mh\w+|learnIntro)$/;

export class Speak {
  // shortcut: clips are kept in memory, so each sentence is paid for once per server run; write them to disk if restarts get costly.
  private readonly clips = new Map<string, Buffer>();
  constructor(private readonly key: string | undefined, private readonly request: typeof fetch = fetch) {}

  /** "call_" + a line of the fixed call script, or the sample family of the try-a-call page. Never case data. */
  private callLine(lang: string, name: string) {
    const language = callLanguage(lang), key = name.slice(5);
    if (!language || !name.startsWith("call_")) return undefined;
    if (key === "FAMILY") return familyLine(language, { sons: 2, daughters: 1, spouses: 1, others: 0 });
    // The read-back: what she is told she said.
    const said = /^(missing|wrong)_([0-2])$/.exec(key);
    if (said) return callScript[language][said[1] as "missing" | "wrong"][Number(said[2])];
    const line = (callScript[language] as unknown as Record<string, unknown>)[key];
    return Object.hasOwn(callScript[language], key) && typeof line === "string" ? line : undefined;
  }

  async audio(lang: string, name: string) {
    const screen = speakable.test(name) && Object.hasOwn(more, name) && (lang === "kn" || lang === "en") ? more[name]![lang === "kn" ? 1 : 0] : undefined;
    const text = screen ?? this.callLine(lang, name);
    if (!text || !this.key) throw hidden();
    const id = lang + "|" + name, saved = this.clips.get(id);
    if (saved) return saved;
    const response = await this.request("https://api.sarvam.ai/text-to-speech", { method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { "api-subscription-key": this.key, "content-type": "application/json" },
      body: JSON.stringify({ text, language_code: lang + "-IN", model: "bulbul:v3" }) }).catch(() => undefined);
    const audio = response?.ok ? ((await response.json()) as { audios?: string[] }).audios?.[0] : undefined;
    if (!audio) throw new LiRAError(503, "VOICE_UNAVAILABLE");
    const clip = Buffer.from(audio, "base64");
    this.clips.set(id, clip);
    return clip;
  }
}
