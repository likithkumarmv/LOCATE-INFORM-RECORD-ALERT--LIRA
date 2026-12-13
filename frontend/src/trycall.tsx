import { useEffect, useRef, useState } from "react";
import { callLanguage, callScript, familyLine, type CallLanguage, type Lines } from "../../apps/api/adapters/telephony/callScript";
import { celebrate } from "./motion";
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
  const lines = callScript[language];
  const said = step === "CHECK" ? String(lines[("CHECK_PRESS_" + key_) as keyof Lines]) : step === "READBACK" ? [lines.youSaid, lines.missing[missing]!, lines.wrong[wrong]!, lines.READBACK_CONFIRM].join(" ") : (step === "MISSING" && !live ? familyLine(language, { sons: 2, daughters: 1, spouses: 1, others: 0 }) + " " : "") + String(lines[prompt[step]]);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); return () => speechSynthesis?.cancel(); }, []);
  const press = async (key: string) => {
    speechSynthesis?.cancel();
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
  const speak = () => { const voice = new SpeechSynthesisUtterance(said); voice.lang = language + "-IN"; speechSynthesis.cancel(); speechSynthesis.speak(voice); };
  const status = step === "SILENT" ? ["bad", "trySilent"] : step === "PERSON" ? ["warn", "tryPerson"] : step === "UNPROVEN" ? ["warn", "HEARD_NOT_CONFIRMED"] : missing === 2 || wrong === 2 ? ["bad", "OBJECTION_PENDING"] : missing === 1 || wrong === 1 ? ["warn", "HEARD_DISPUTED"] : ["ok", "HEARD_CONFIRMED"];
  return <dialog ref={ref} className="phone" aria-label={t("tryCall")} onClose={close} onClick={event => { if (event.target === ref.current) close(); }}
    onKeyDown={event => { if (keys[step].includes(event.key)) void press(event.key); }}>
    <div className="phone-body">
      <div className="row between"><strong>LiRA</strong><button type="button" className="iconbtn" aria-label={t("cancel")} onClick={close}>✕</button></div>
      <p className="muted">{live ? t("duressHint") : t("tryNote")}</p>
      <div className="seg langs" role="group" aria-label={t("callLang")}>{(Object.keys(languages) as CallLanguage[]).map(code =>
        <button key={code} type="button" aria-pressed={language === code} onClick={() => { speechSynthesis?.cancel(); setLanguage(code); }}>{languages[code]}</button>)}</div>
      <div className="wave" aria-hidden="true">{Array.from({ length: 24 }, (_, index) => <i key={index} style={{ animationDelay: index % 8 * .11 + "s" }} />)}</div>
      <p className="said" key={step + language} lang={language} aria-live="polite">{said}</p>
      {"speechSynthesis" in window && <button type="button" className="btn btn-quiet" onClick={speak}>♪ {t("trySpeak")}</button>}
      {(step === "DONE" || step === "UNPROVEN" || step === "SILENT" || step === "PERSON") && <p className="row"><span>{t("tryResult")}:</span><span className={"badge badge-" + status[0]}>{t(status[1]!)}</span></p>}
      {keys[step].length
        ? <div className="keypad">{["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map(key =>
          <button key={key} type="button" disabled={!keys[step].includes(key)} onClick={() => void press(key)}>{key}</button>)}</div>
        : !live && <button type="button" className="btn" onClick={() => { setStep("OPENING"); setMissing(0); setWrong(0); }}>{t("tryAgain")}</button>}
    </div>
  </dialog>;
}
