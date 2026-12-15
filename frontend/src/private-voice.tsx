import { useEffect, useRef, useState } from "react";
import { recordVoice, toVoiceSamples } from "./private-voice-audio";
import { voiceEngine, voiceLanguages, type VoiceLanguage, type VoiceRequest, type VoiceResponse } from "./private-voice-protocol";
import { useText } from "./ui";

type Phase = "idle" | "prepare" | "ready" | "permission" | "listening" | "transcribing" | "empty" | "model-error" | "mic-error";

export function voiceReviewCues(transcript: string) {
  const text = transcript.normalize("NFC").toLocaleLowerCase();
  return {
    familyMention: /\b(sister|daughter|brother|child|son|widow)\b|ಅಕ್ಕ|ತಂಗಿ|ಮಗಳು|ಮಗ|ಅಣ್ಣ|ತಮ್ಮ|மகள்|சகோதரி|కూతురు|సోదరి|मुलगी|बहीण/u.test(text),
    needsHumanReview: true,
  };
}

export function PrivateVoice() {
  const { lang } = useText();
  const [language, setLanguage] = useState<VoiceLanguage>(lang);
  const [agreed, setAgreed] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const engine = useRef<Worker | null>(null);
  const ready = useRef(false);
  const decoding = useRef(false);
  const recording = useRef<AbortController | null>(null);
  const finish = useRef<(() => void) | null>(null);
  const copy = (en: string, kn: string) => lang === "en" ? en : kn;

  function cancelWork(changeModel = false) {
    recording.current?.abort();
    recording.current = null;
    finish.current = null;
    if (changeModel || !ready.current || decoding.current) {
      engine.current?.terminate();
      engine.current = null;
      ready.current = false;
      decoding.current = false;
    }
  }

  function clear(changeModel = false) {
    cancelWork(changeModel);
    setAgreed(false);
    setTranscript("");
    setPhase(ready.current ? "ready" : "idle");
  }

  useEffect(() => () => {
    recording.current?.abort();
    engine.current?.terminate();
    engine.current = null;
  }, []);

  function post(worker: Worker, message: VoiceRequest) {
    worker.postMessage(message, message.kind === "transcribe" ? [message.samples.buffer] : []);
  }

  function prepare() {
    setProgress(0);
    setPhase("prepare");
    try {
      const worker = new Worker(new URL("./private-voice-worker.ts", import.meta.url), { type: "module" });
      engine.current = worker;
      const fail = () => {
        if (engine.current !== worker) return;
        recording.current?.abort();
        worker.terminate();
        engine.current = null;
        ready.current = false;
        decoding.current = false;
        setPhase("model-error");
      };
      worker.onerror = fail;
      worker.onmessage = ({ data }: MessageEvent<VoiceResponse>) => {
        if (engine.current !== worker) return;
        if (data.kind === "progress") setProgress(data.percent);
        if (data.kind === "ready") { ready.current = true; setPhase("ready"); }
        if (data.kind === "error") fail();
        if (data.kind === "result") {
          decoding.current = false;
          setTranscript(data.transcript);
          setPhase(data.transcript ? "ready" : "empty");
        }
      };
      post(worker, { kind: "prepare", language });
    } catch {
      engine.current?.terminate();
      engine.current = null;
      setPhase("model-error");
    }
  }

  async function listen() {
    if (!agreed || recording.current || decoding.current) return;
    if (!ready.current) { prepare(); return; }
    const worker = engine.current;
    if (!worker) return;
    const controller = new AbortController();
    recording.current = controller;
    setPhase("permission");
    setTranscript("");
    try {
      const blob = await recordVoice(controller.signal, stop => {
        finish.current = stop;
        setPhase("listening");
      });
      controller.signal.throwIfAborted();
      finish.current = null;
      setPhase("transcribing");
      const samples = await toVoiceSamples(blob);
      controller.signal.throwIfAborted();
      decoding.current = true;
      post(worker, { kind: "transcribe", language, samples });
    } catch {
      if (!controller.signal.aborted) {
        decoding.current = false;
        setPhase("mic-error");
      }
    } finally {
      if (recording.current === controller) {
        recording.current = null;
        finish.current = null;
      }
    }
  }

  const busy = phase === "prepare" || phase === "permission" || phase === "listening" || phase === "transcribing";
  const cues = voiceReviewCues(transcript);
  const status: Record<Phase, string> = {
    idle: "",
    prepare: copy(`Loading the speech model on this device (${progress}%).`, `ಈ ಸಾಧನದಲ್ಲಿ ಧ್ವನಿ ಮಾದರಿಯನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ (${progress}%).`),
    ready: copy("Speech model ready. Start the microphone when the speaker is ready.", "ಧ್ವನಿ ಮಾದರಿ ಸಿದ್ಧವಾಗಿದೆ. ಮಾತನಾಡುವವರು ಸಿದ್ಧರಾದಾಗ ಮೈಕ್ರೊಫೋನ್ ಪ್ರಾರಂಭಿಸಿ."),
    permission: copy("Waiting for microphone access.", "ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ."),
    listening: copy("Listening on this device for up to 20 seconds.", "ಈ ಸಾಧನದಲ್ಲಿ 20 ಸೆಕೆಂಡುಗಳವರೆಗೆ ಆಲಿಸಲಾಗುತ್ತಿದೆ."),
    transcribing: copy("Transcribing on this device.", "ಈ ಸಾಧನದಲ್ಲಿ ಲಿಪ್ಯಂತರ ಮಾಡಲಾಗುತ್ತಿದೆ."),
    empty: copy("No speech was transcribed. Try again or type the words.", "ಮಾತಿನ ಲಿಪ್ಯಂತರವಾಗಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಪದಗಳನ್ನು ಟೈಪ್ ಮಾಡಿ."),
    "model-error": copy("The local speech model could not load or transcribe. Try again or type the words.", "ಸ್ಥಳೀಯ ಧ್ವನಿ ಮಾದರಿ ಕಾರ್ಯನಿರ್ವಹಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಪದಗಳನ್ನು ಟೈಪ್ ಮಾಡಿ."),
    "mic-error": copy("The microphone could not be used. Check access or type the words.", "ಮೈಕ್ರೊಫೋನ್ ಬಳಸಲಾಗಲಿಲ್ಲ. ಅನುಮತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಪದಗಳನ್ನು ಟೈಪ್ ಮಾಡಿ."),
  };
  return <div className="stack">
    <h3>{copy("Private voice review", "ಖಾಸಗಿ ಧ್ವನಿ ಪರಿಶೀಲನೆ")}</h3>
    <p className="muted">{copy("The first use of a speech model downloads about 100 MB. Speech and transcripts stay in this tab.",
      "ಧ್ವನಿ ಮಾದರಿಯ ಮೊದಲ ಬಳಕೆಯಲ್ಲಿ ಸುಮಾರು 100 MB ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತದೆ. ಮಾತು ಮತ್ತು ಲಿಪ್ಯಂತರ ಈ ಟ್ಯಾಬ್‌ನಲ್ಲೇ ಇರುತ್ತವೆ.")}</p>
    <label className="field"><span>{copy("Speech language", "ಮಾತಿನ ಭಾಷೆ")}</span>
      <select value={language} onChange={event => {
        const next = event.target.value as VoiceLanguage;
        clear(voiceEngine(language) !== voiceEngine(next));
        setLanguage(next);
      }}>
        {Object.entries(voiceLanguages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
    </label>
    {language === "mr" && <p className="muted">{copy("Marathi speech may appear in the Latin alphabet. Review the words before using them.",
      "ಮರಾಠಿ ಮಾತು ಲ್ಯಾಟಿನ್ ಲಿಪಿಯಲ್ಲಿ ಕಾಣಿಸಬಹುದು. ಬಳಸುವ ಮೊದಲು ಪದಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.")}</p>}
    <label className="check"><input type="checkbox" checked={agreed} onChange={event => event.target.checked ? setAgreed(true) : clear()} />
      <span>{copy("The speaker agrees to use the microphone for on-device transcription.", "ಸಾಧನದಲ್ಲೇ ಧ್ವನಿ ಲಿಪ್ಯಂತರಕ್ಕೆ ಮೈಕ್ರೊಫೋನ್ ಬಳಸಲು ಮಾತನಾಡುವವರು ಒಪ್ಪಿದ್ದಾರೆ.")}</span></label>
    <div className="row">
      <button className="btn" type="button" disabled={!agreed || busy} onClick={() => void listen()}>
        {ready.current ? copy("Start private transcription", "ಖಾಸಗಿ ಲಿಪ್ಯಂತರ ಪ್ರಾರಂಭಿಸಿ") : copy("Load on-device speech model", "ಸಾಧನದ ಧ್ವನಿ ಮಾದರಿಯನ್ನು ಲೋಡ್ ಮಾಡಿ")}
      </button>
      {phase === "listening" && <button className="btn" type="button" onClick={() => finish.current?.()}>{copy("Finish and transcribe", "ಮುಗಿಸಿ ಲಿಪ್ಯಂತರ ಮಾಡಿ")}</button>}
      <button className="btn btn-quiet" type="button" onClick={() => clear()}>{copy("Stop and clear", "ನಿಲ್ಲಿಸಿ ಅಳಿಸಿ")}</button>
    </div>
    {status[phase] && <p role="status">{status[phase]}</p>}
    <label className="field"><span>{copy("Transcript for local review", "ಸ್ಥಳೀಯ ಪರಿಶೀಲನೆಗೆ ಲಿಪ್ಯಂತರ")}</span>
      <textarea maxLength={1500} spellCheck={false} autoComplete="off" value={transcript} onChange={event => setTranscript(event.target.value)} /></label>
    {transcript.trim() && <p role="status">{cues.familyMention
      ? copy("Family relationship mentioned. Review who was mentioned and check the case record independently.", "ಕುಟುಂಬ ಸಂಬಂಧ ಉಲ್ಲೇಖವಾಗಿದೆ. ಯಾರ ಬಗ್ಗೆ ಹೇಳಲಾಗಿದೆ ಎಂದು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಕಡತವನ್ನು ಸ್ವತಂತ್ರವಾಗಿ ಪರಿಶೀಲಿಸಿ.")
      : copy("Review the words yourself. An unclear or incomplete transcription still requires follow-up.", "ಪದಗಳನ್ನು ನೀವೇ ಪರಿಶೀಲಿಸಿ. ಅಸ್ಪಷ್ಟ ಅಥವಾ ಅಪೂರ್ಣ ಲಿಪ್ಯಂತರಕ್ಕೆ ಮುಂದಿನ ಕ್ರಮ ಅಗತ್ಯ.")}</p>}
  </div>;
}
