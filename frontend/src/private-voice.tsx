import { useEffect, useRef, useState } from "react";
import { useText } from "./ui";

const locales = { kn: "kn-IN", en: "en-IN", ta: "ta-IN", te: "te-IN", mr: "mr-IN" } as const;
type Language = keyof typeof locales;
type Recognition = {
  processLocally?: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type Options = { langs: string[]; processLocally: true };
type Engine = {
  new(): Recognition;
  available?: (options: Options) => Promise<string>;
  install?: (options: Options) => Promise<boolean>;
};
function onDeviceEngine() {
  return (window as Window & { SpeechRecognition?: Engine; webkitSpeechRecognition?: Engine }).SpeechRecognition
    ?? (window as Window & { webkitSpeechRecognition?: Engine }).webkitSpeechRecognition;
}
export function voiceReviewCues(transcript: string) {
  const text = transcript.normalize("NFC").toLocaleLowerCase();
  return {
    familyMention: /\b(sister|daughter|brother|child|son|widow)\b|ಅಕ್ಕ|ತಂಗಿ|ಮಗಳು|ಮಗ|ಅಣ್ಣ|ತಮ್ಮ|மகள்|சகோதரி|కూతురు|సోదరి|मुलगी|बहीण/u.test(text),
    needsHumanReview: true,
  };
}

export function PrivateVoice() {
  const { lang } = useText();
  const [language, setLanguage] = useState<Language>(lang);
  const [agreed, setAgreed] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [state, setState] = useState("idle");
  const [installable, setInstallable] = useState(false);
  const active = useRef<Recognition | null>(null);
  const cutoff = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const generation = useRef(0);
  const copy = (en: string, kn: string) => lang === "en" ? en : kn;
  function clear() {
    generation.current++;
    clearTimeout(cutoff.current);
    active.current?.abort();
    active.current = null;
    setTranscript(""); setAgreed(false); setState("idle"); setInstallable(false);
  }
  useEffect(() => () => { generation.current++; clearTimeout(cutoff.current); active.current?.abort(); active.current = null; }, []);

  async function listen(install: boolean) {
    if (!agreed || active.current) return;
    const ticket = ++generation.current;
    const engine = onDeviceEngine();
    const options: Options = { langs: [locales[language]], processLocally: true };
    if (!engine?.available) { setState("unsupported"); return; }
    setState("checking"); setInstallable(false);
    try {
      if (install && (!engine.install || !(await engine.install(options)))) throw new Error("PACK_UNAVAILABLE");
      const available = await engine.available(options);
      if (ticket !== generation.current) return;
      if (available !== "available") {
        setInstallable(available === "downloadable" && Boolean(engine.install));
        setState("language"); return;
      }
      const recognition = new engine();
      if (!("processLocally" in recognition)) { setState("unsupported"); return; }
      recognition.processLocally = true;
      if (recognition.processLocally !== true) { setState("unsupported"); return; }
      recognition.lang = locales[language];
      recognition.onresult = event => {
        if (ticket !== generation.current) return;
        setTranscript(Array.from(event.results, result => result[0]?.transcript ?? "").join(" ").slice(0, 1500));
      };
      recognition.onend = () => { if (ticket === generation.current) { clearTimeout(cutoff.current); active.current = null; setState(current => current === "error" ? current : "idle"); } };
      recognition.onerror = () => { if (ticket === generation.current) setState("error"); };
      active.current = recognition;
      recognition.start();
      cutoff.current = setTimeout(() => recognition.abort(), 30_000);
      setState("listening");
    } catch {
      if (ticket === generation.current) { active.current = null; setState("error"); }
    }
  }
  const waiting = state === "checking" || state === "listening";
  const cues = voiceReviewCues(transcript);
  return <div className="stack">
    <h3>{copy("Private voice review", "ಖಾಸಗಿ ಧ್ವನಿ ಪರಿಶೀಲನೆ")}</h3>
    <label className="field"><span>{copy("Speech language", "ಮಾತಿನ ಭಾಷೆ")}</span>
      <select value={language} onChange={event => { clear(); setLanguage(event.target.value as Language); }}>
        <option value="kn">ಕನ್ನಡ</option><option value="en">English</option><option value="ta">தமிழ்</option><option value="te">తెలుగు</option><option value="mr">मराठी</option>
      </select>
    </label>
    <label className="check"><input type="checkbox" checked={agreed} onChange={event => event.target.checked ? setAgreed(true) : clear()} />
      <span>{copy("The speaker agrees to use the microphone for on-device transcription.", "ಸಾಧನದಲ್ಲೇ ಧ್ವನಿ ಲಿಪ್ಯಂತರಕ್ಕೆ ಮೈಕ್ರೊಫೋನ್ ಬಳಸಲು ಮಾತನಾಡುವವರು ಒಪ್ಪಿದ್ದಾರೆ.")}</span></label>
    <div className="row">
      <button className="btn" type="button" disabled={!agreed || waiting} onClick={() => void listen(false)}>{copy("Start private transcription", "ಖಾಸಗಿ ಲಿಪ್ಯಂತರ ಪ್ರಾರಂಭಿಸಿ")}</button>
      {installable && <button className="btn btn-quiet" type="button" onClick={() => void listen(true)}>{copy("Install language pack and start", "ಭಾಷಾ ಪ್ಯಾಕ್ ಸ್ಥಾಪಿಸಿ ಪ್ರಾರಂಭಿಸಿ")}</button>}
      <button className="btn btn-quiet" type="button" onClick={clear}>{copy("Stop and clear", "ನಿಲ್ಲಿಸಿ ಅಳಿಸಿ")}</button>
    </div>
    {state !== "idle" && <p role="status">{({
      checking: copy("Checking the on-device language pack.", "ಸಾಧನದ ಭಾಷಾ ಪ್ಯಾಕ್ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ."),
      listening: copy("Listening on this device.", "ಈ ಸಾಧನದಲ್ಲಿ ಆಲಿಸಲಾಗುತ್ತಿದೆ."),
      unsupported: copy("On-device recognition is unavailable in this browser. Type the words for local review.", "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಸಾಧನದ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ. ಸ್ಥಳೀಯ ಪರಿಶೀಲನೆಗೆ ಪದಗಳನ್ನು ಟೈಪ್ ಮಾಡಿ."),
      language: copy("An on-device pack is unavailable for this language. Type the words for local review.", "ಈ ಭಾಷೆಗೆ ಸಾಧನದ ಪ್ಯಾಕ್ ಲಭ್ಯವಿಲ್ಲ. ಸ್ಥಳೀಯ ಪರಿಶೀಲನೆಗೆ ಪದಗಳನ್ನು ಟೈಪ್ ಮಾಡಿ."),
      error: copy("Private transcription could not start or finish. Check the microphone or type the words below.", "ಖಾಸಗಿ ಲಿಪ್ಯಂತರ ವಿಫಲವಾಗಿದೆ. ಮೈಕ್ರೊಫೋನ್ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಪದಗಳನ್ನು ಟೈಪ್ ಮಾಡಿ."),
    } as Record<string, string>)[state]}</p>}
    <label className="field"><span>{copy("Transcript for local review", "ಸ್ಥಳೀಯ ಪರಿಶೀಲನೆಗೆ ಲಿಪ್ಯಂತರ")}</span>
      <textarea maxLength={1500} spellCheck={false} autoComplete="off" value={transcript} onChange={event => setTranscript(event.target.value)} /></label>
    {transcript.trim() && <p role="status">{cues.familyMention
      ? copy("Family relationship mentioned. Review who was mentioned and check the case record independently.", "ಕುಟುಂಬ ಸಂಬಂಧ ಉಲ್ಲೇಖವಾಗಿದೆ. ಯಾರ ಬಗ್ಗೆ ಹೇಳಲಾಗಿದೆ ಎಂದು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಕಡತವನ್ನು ಸ್ವತಂತ್ರವಾಗಿ ಪರಿಶೀಲಿಸಿ.")
      : copy("Review the words yourself. An unclear or incomplete transcription still requires follow-up.", "ಪದಗಳನ್ನು ನೀವೇ ಪರಿಶೀಲಿಸಿ. ಅಸ್ಪಷ್ಟ ಅಥವಾ ಅಪೂರ್ಣ ಲಿಪ್ಯಂತರಕ್ಕೆ ಮುಂದಿನ ಕ್ರಮ ಅಗತ್ಯ.")}</p>}
  </div>;
}
