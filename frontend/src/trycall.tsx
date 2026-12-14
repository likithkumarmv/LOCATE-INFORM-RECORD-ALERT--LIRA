import { useEffect, useRef, useState } from "react";
import { callLanguage, callScript, familyLine, type CallLanguage, type Lines } from "../../apps/api/adapters/telephony/callScript";
import { read, type Listed } from "../../packages/domain/missingHeir";
import { celebrate } from "./motion";
import { hush, speak as play } from "./speak";
import { useText } from "./ui";

const languages: Record<CallLanguage, string> = { kn: "ಕನ್ನಡ", en: "English", ta: "தமிழ்", te: "తెలుగు", mr: "मराठी" };
type Step = "OPENING" | "MISSING" | "WRONG" | "READBACK" | "CHECK" | "TAKEBACK" | "CONSENT" | "DONE" | "LATER" | "UNPROVEN" | "SILENT" | "PERSON";
const prompt: Record<Step, keyof Lines> = { OPENING: "OPENING_SAFETY_DPDP", MISSING: "ITEM_ANYONE_MISSING", WRONG: "ITEM_ANYONE_WRONG",
  READBACK: "READBACK_CONFIRM", CHECK: "CHECK_PRESS_3", TAKEBACK: "CHANGE_PRESS_3", UNPROVEN: "NOT_CONFIRMED_GOODBYE", SILENT: "CLOSE_RECEIPT_AND_LEGAL_AID", PERSON: "LATER_GOODBYE", CONSENT: "CONSENT_RECORD_RETAIN_ALERT", DONE: "CLOSE_RECEIPT_AND_LEGAL_AID", LATER: "LATER_GOODBYE" };
const keys: Record<Step, string[]> = { OPENING: ["1", "9", "0", "8", "*"], MISSING: ["1", "2", "3", "8", "*"], WRONG: ["1", "2", "3", "8", "*"], READBACK: ["1", "2", "8", "*"], CONSENT: ["1", "2", "8", "*"], CHECK: ["1", "2", "3", "4", "5", "6", "7", "8", "*"], TAKEBACK: ["1", "3", "8", "*"], DONE: [], LATER: [], UNPROVEN: [], SILENT: [], PERSON: [] };
const stepOf = (name: string): Step => name.startsWith("CHECK_PRESS_") ? "CHECK" : name === "STATUS_BACK" ? "TAKEBACK" : (Object.entries(prompt).find(([, value]) => value === name)?.[0] ?? "DONE") as Step;

/** The real call script, pressed by the visitor. It runs only in this page and stores nothing. */
export function TryCall({ close, live }: { close: () => void; live?: (key: string) => Promise<string | undefined> }) {
  const { t, lang } = useText();
  const ref = useRef<HTMLDialogElement>(null);
  const [language, setLanguage] = useState<CallLanguage>(callLanguage(lang) ?? "kn");
  const [step, setStep] = useState<Step>("OPENING");
  const [missing, setMissing] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [key_, setKey] = useState("3");
  const [missed, setMissed] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<"idle" | "playing" | "done" | "unavailable">("idle");
  const audioAttempt = useRef(0);
  const lines = callScript[language];
  const said = step === "CHECK" ? String(lines[("CHECK_PRESS_" + key_) as keyof Lines]) : step === "READBACK" ? [lines.youSaid, lines.missing[missing]!, lines.wrong[wrong]!, lines.READBACK_CONFIRM].join(" ") : (step === "MISSING" && !live ? familyLine(language, { sons: 2, daughters: 1, spouses: 1, others: 0 }) + " " : "") + String(lines[prompt[step]]);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); return hush; }, []);
  const press = async (key: string) => {
    audioAttempt.current++;
    hush();
    setVoiceStatus("idle");
    if (live) {
      // The server decides what comes next; the answers are kept here only to read them back.
      const next = await live(key);
      if (!next) return;
      if (step === "MISSING") setMissing(Number(key) - 1);
      if (step === "WRONG") setWrong(Number(key) - 1);
      if (next.startsWith("CHECK_PRESS_")) setKey(next.slice(-1));
      setStep(stepOf(next));
      return;
    }
    if (key === "*") setStep("SILENT");
    else if (key === "8") setStep("LATER");
    else if (step === "OPENING") setStep(key === "1" ? "MISSING" : key === "0" ? "PERSON" : "LATER");
    else if (step === "MISSING") { setMissing(Number(key) - 1); setStep("WRONG"); }
    else if (step === "WRONG") { setWrong(Number(key) - 1); setStep("READBACK"); }
    else if (step === "READBACK") {
      if (key !== "1") return setStep("MISSING");
      if (missing || wrong) return setStep("CONSENT");
      setKey(String(2 + Math.floor(Math.random() * 6))); setMissed(false); setStep("CHECK");
    } else if (step === "CHECK") {
      if (key === key_) setStep("CONSENT"); else if (!missed) setMissed(true); else setStep("UNPROVEN");
    }
    else if (step === "CONSENT") { setStep("DONE"); celebrate(innerWidth / 2, innerHeight / 2); }
  };
  // Every new line is read by itself, in the server's voice; the device voice is only the fallback.
  const names = step === "MISSING" && !live ? ["call_FAMILY", "call_ITEM_ANYONE_MISSING"] : step === "CHECK" ? ["call_CHECK_PRESS_" + key_] : step === "READBACK" ? ["call_youSaid", "call_missing_" + missing, "call_wrong_" + wrong, "call_READBACK_CONFIRM"] : ["call_" + prompt[step]];
  const speak = async () => {
    const attempt = ++audioAttempt.current;
    setVoiceStatus("playing");
    const heard = await play(language, names, [said]);
    if (attempt === audioAttempt.current) setVoiceStatus(heard ? "done" : "unavailable");
  };
  const status = step === "SILENT" ? ["bad", "trySilent"] : step === "PERSON" ? ["warn", "tryPerson"] : step === "UNPROVEN" ? ["warn", "HEARD_NOT_CONFIRMED"] : missing === 2 || wrong === 2 ? ["bad", "OBJECTION_PENDING"] : missing === 1 || wrong === 1 ? ["warn", "HEARD_DISPUTED"] : ["ok", "HEARD_CONFIRMED"];
  return <dialog ref={ref} className="phone" aria-label={t("tryCall")} onClose={close} onClick={event => { if (event.target === ref.current) close(); }}
    onKeyDown={event => { if (keys[step].includes(event.key)) void press(event.key); }}>
    <div className="phone-body">
      <div className="row between"><strong>LiRA</strong><button type="button" className="iconbtn" aria-label={t("cancel")} onClick={close}>✕</button></div>
      <p className="muted">{live ? t("duressHint") : t("tryNote")}</p>
      <div className="seg langs" role="group" aria-label={t("callLang")}>{(Object.keys(languages) as CallLanguage[]).map(code =>
        <button key={code} type="button" aria-pressed={language === code} onClick={() => { audioAttempt.current++; hush(); setVoiceStatus("idle"); setLanguage(code); }}>{languages[code]}</button>)}</div>
      <div className="wave" aria-hidden="true">{Array.from({ length: 24 }, (_, index) => <i key={index} style={{ animationDelay: index % 8 * .11 + "s" }} />)}</div>
      <div aria-live="polite"><p className="said" key={step + language} lang={language}>{said}</p></div>
      <button type="button" className="btn btn-quiet" onClick={() => void speak()}>{voiceStatus === "playing" ? "■ " : "▶ "}{t("trySpeak")}</button>
      <p className="phone-audio-status" role="status">{voiceStatus === "unavailable"
        ? (language === "kn" ? "ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ಮೇಲಿನ ಪಠ್ಯವನ್ನು ಓದಿ." : "Audio unavailable. Read the call script above.")
        : voiceStatus === "playing" ? (language === "kn" ? "ಧ್ವನಿ ನಡೆಯುತ್ತಿದೆ…" : "Playing audio…")
          : voiceStatus === "idle" ? (language === "kn" ? "ಧ್ವನಿ ಕೇಳಲು ಮೇಲಿನ ಗುಂಡಿ ಒತ್ತಿ." : "Press the button to hear this step.") : ""}</p>
      {(step === "DONE" || step === "UNPROVEN" || step === "SILENT" || step === "PERSON") && <p className="row"><span>{t("tryResult")}:</span><span className={"badge badge-" + status[0]}>{t(status[1]!)}</span></p>}
      {keys[step].length
        ? <div className="keypad">{["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map(key =>
          <button key={key} type="button" disabled={!keys[step].includes(key)} onClick={() => void press(key)}>{key}</button>)}</div>
        : !live && <button type="button" className="btn" onClick={() => { setStep("OPENING"); setMissing(0); setWrong(0); }}>{t("tryAgain")}</button>}
    </div>
  </dialog>;
}

// A made-up family: one son and two daughters, all living. The second daughter is speaking.
const sample: Listed[] = [["H1", "M"], ["H2", "F"], ["H3", "F"]].map(([token, sex]) => ({ token: token!, kin: "CHILD", via: false, sex: sex!, alive: "ALIVE" }));
const examples = {
  en: ["My late sister's son lives in Pune.", "My father had a second wife in the next village.", "My brother and my sister agree with the list."],
  kn: ["ನನ್ನ ತಂಗಿಯ ಮಗ ಪುಣೆಯಲ್ಲಿ ವಾಸಿಸುತ್ತಾನೆ.", "ನನ್ನ ತಂದೆಗೆ ಪಕ್ಕದ ಊರಲ್ಲಿ ಎರಡನೇ ಹೆಂಡತಿ ಇದ್ದರು.", "ನನ್ನ ಅಣ್ಣ ಮತ್ತು ಅಕ್ಕ ಪಟ್ಟಿಗೆ ಒಪ್ಪುತ್ತಾರೆ."],
};

/** What the desk does with a sentence, shown with no sign-in. Only the word rules run here; the AI runs inside the desk. */
export function MissingDemo({ close }: { close: () => void }) {
  const { t, lang } = useText();
  const ref = useRef<HTMLDialogElement>(null);
  const options = examples[lang];
  const [text, setText] = useState(options[0]!);
  const [shown, setShown] = useState<string>();
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  useEffect(() => { setText(options[0]!); setShown(undefined); }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps -- reset only when the interface language changes.
  const missing = shown === undefined ? undefined : read(shown, [], sample, "H2").missing;
  return <dialog ref={ref} className="phone missing-demo" aria-label={t("seeMissing")} onClose={close} onClick={event => { if (event.target === ref.current) close(); }}>
    <div className="phone-body">
      <div className="row between"><strong>{t("seeMissing")}</strong><button type="button" className="iconbtn" aria-label={t("cancel")} onClick={close}>✕</button></div>
      <p>{t("demoList")}</p>
      <div className="row missing-demo-examples">{options.map((line, i) => <button key={line} type="button" className="btn btn-quiet" onClick={() => { setText(line); setShown(undefined); }}>{t("demoExample")} {i + 1}</button>)}</div>
      <textarea rows={3} maxLength={300} value={text} aria-label={t("missSaid")} onChange={event => { setText(event.target.value); setShown(undefined); }} />
      <button type="button" className="btn" onClick={() => setShown(text)}>{t("missRead")}</button>
      {missing && <div role="status">
        <p><span className={"badge badge-" + (missing.length ? "bad" : "ok")}>{t(missing.length ? "demoHeld" : "demoNone")}</span></p>
        {missing.map((row, i) => <p key={i} className="notice notice-bad"><strong>{t("missWho")} {t(row.relation)}{row.sex !== "UNKNOWN" ? " (" + t("miss_" + row.sex) + ")" : ""}</strong><br />“{row.quote}”</p>)}
      </div>}
      <p className="muted">{t("demoHonest")}</p>
    </div>
  </dialog>;
}
