import { useEffect, useRef, useState } from "react";
import type { Goal, Story } from "./demo";
import { read, type Listed } from "../../packages/domain/missingHeir";

type Lang = "en" | "kn";
type Line = readonly [string, string];
type RecordCard = { name: Line; value: Line; detail: Line };
type Mission = {
  records: [RecordCard, RecordCard]; person: "H1" | "H2"; key: "1" | "2";
  finding: Line; unsafe: Line; safe: Line; safety: Line; next: Line;
};

const missions: Record<Goal, Mission> = {
  inherit: {
    records: [
      { name: ["Applicant's family list", "ಅರ್ಜಿದಾರರ ಕುಟುಂಬ ಪಟ್ಟಿ"], value: ["H1 only", "H1 ಮಾತ್ರ"], detail: ["H1 reports that no other daughter is listed.", "ಬೇರೆ ಮಗಳು ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲ ಎಂದು H1 ಹೇಳುತ್ತಾರೆ."] },
      { name: ["Sample family-tree note", "ಮಾದರಿ ವಂಶವೃಕ್ಷ ಟಿಪ್ಪಣಿ"], value: ["Another daughter mentioned", "ಮತ್ತೊಬ್ಬ ಮಗಳು ಉಲ್ಲೇಖಿತ"], detail: ["The source is unverified. It raises a question; it cannot prove H2's identity.", "ಮೂಲ ಪರಿಶೀಲಿತವಾಗಿಲ್ಲ. ಇದು ಪ್ರಶ್ನೆ ಎತ್ತುತ್ತದೆ; H2 ರ ಗುರುತನ್ನು ಸಾಬೀತು ಮಾಡುವುದಿಲ್ಲ."] },
    ],
    person: "H1", key: "1",
    finding: ["The records may omit a daughter. Ask H1 privately, then locate H2 independently.", "ದಾಖಲೆಯಲ್ಲಿ ಮಗಳು ಬಿಟ್ಟಿರಬಹುದು. H1 ಅನ್ನು ಖಾಸಗಿಯಾಗಿ ಕೇಳಿ, ನಂತರ H2 ಅನ್ನು ಸ್ವತಂತ್ರವಾಗಿ ಹುಡುಕಿ."],
    unsafe: ["Mark H1 as the only heir", "H1 ಒಬ್ಬರೇ ವಾರಸುದಾರರು ಎಂದು ಗುರುತಿಸಿ"],
    safe: ["Keep incomplete; verify H2", "ಅಪೂರ್ಣವಾಗಿಡಿ; H2 ಪರಿಶೀಲಿಸಿ"],
    safety: ["A call is a reported statement, not identity proof or consent from H2. A reviewer needs source evidence before any official filing.", "ಕರೆ ಹೇಳಿಕೆಯಾಗಿದೆ; H2 ರ ಗುರುತು ಅಥವಾ ಒಪ್ಪಿಗೆಯ ಸಾಕ್ಷ್ಯವಲ್ಲ. ಅಧಿಕೃತ ಸಲ್ಲಿಕೆಗೆ ಮೊದಲು ಪರಿಶೀಲಕರು ಮೂಲ ಸಾಕ್ಷ್ಯ ನೋಡಬೇಕು."],
    next: ["H2 needs a separate private contact and an independently checked family-tree source.", "H2 ರೊಂದಿಗೆ ಪ್ರತ್ಯೇಕ ಖಾಸಗಿ ಸಂಪರ್ಕ ಮತ್ತು ಸ್ವತಂತ್ರವಾಗಿ ಪರಿಶೀಲಿಸಿದ ವಂಶವೃಕ್ಷ ಮೂಲ ಬೇಕು."],
  },
  sell: {
    records: [
      { name: ["Draft sale terms", "ಕರಡು ಮಾರಾಟ ಷರತ್ತುಗಳು"], value: ["2.40 acres", "2.40 ಎಕರೆ"], detail: ["H1's proposed extent is taken from the draft, not a certified survey.", "H1 ರ ಪ್ರಸ್ತಾವಿತ ವಿಸ್ತೀರ್ಣ ಕರಡಿನಿಂದ ಬಂದಿದೆ, ಪ್ರಮಾಣಿತ ಸರ್ವೆಯಿಂದಲ್ಲ."] },
      { name: ["Sample survey extract", "ಮಾದರಿ ಸರ್ವೆ ದಾಖಲೆ"], value: ["2.14 acres", "2.14 ಎಕರೆ"], detail: ["The extent differs. A current office record is needed to resolve it.", "ವಿಸ್ತೀರ್ಣ ಭಿನ್ನವಾಗಿದೆ. ಪರಿಹರಿಸಲು ಹಾಲಿ ಕಚೇರಿ ದಾಖಲೆ ಬೇಕು."] },
    ],
    person: "H2", key: "2",
    finding: ["The extent differs, and H2 may have an interest. Check the source and hear H2 separately.", "ವಿಸ್ತೀರ್ಣ ಭಿನ್ನವಾಗಿದೆ ಮತ್ತು H2 ರ ಹಿತಾಸಕ್ತಿ ಇರಬಹುದು. ಮೂಲ ಪರಿಶೀಲಿಸಿ, H2 ಅನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಕೇಳಿ."],
    unsafe: ["Proceed as an agreed sale", "ಒಪ್ಪಿಗೆಯ ಮಾರಾಟವಾಗಿ ಮುಂದುವರಿಸಿ"],
    safe: ["Hold sale for human review", "ಮಾನವ ಪರಿಶೀಲನೆಗಾಗಿ ಮಾರಾಟ ತಡೆಹಿಡಿ"],
    safety: ["H2 objects. The objection and survey mismatch must remain visible to the reviewer; a call cannot transfer land.", "H2 ಆಕ್ಷೇಪಿಸಿದ್ದಾರೆ. ಆಕ್ಷೇಪಣೆ ಮತ್ತು ಸರ್ವೆ ವ್ಯತ್ಯಾಸ ಪರಿಶೀಲಕರಿಗೆ ಕಾಣಬೇಕು; ಕರೆ ಜಮೀನು ವರ್ಗಾಯಿಸುವುದಿಲ್ಲ."],
    next: ["Ask the survey and registration offices which corrected records and instrument are needed.", "ಯಾವ ಸರಿಪಡಿಸಿದ ದಾಖಲೆ ಮತ್ತು ಪತ್ರ ಬೇಕು ಎಂದು ಸರ್ವೆ ಹಾಗೂ ನೋಂದಣಿ ಕಚೇರಿಗಳನ್ನು ಕೇಳಿ."],
  },
  borrow: {
    records: [
      { name: ["Loan request", "ಸಾಲದ ವಿನಂತಿ"], value: ["Farm security proposed", "ಜಮೀನು ಭದ್ರತೆ ಪ್ರಸ್ತಾಪ"], detail: ["H1 asks about financing. No lender has approved the terms.", "H1 ಹಣಕಾಸು ಕುರಿತು ಕೇಳುತ್ತಾರೆ. ಯಾವುದೇ ಸಾಲದಾತರು ಷರತ್ತು ಅನುಮೋದಿಸಿಲ್ಲ."] },
      { name: ["Sample land-use entry", "ಮಾದರಿ ಭೂ ಬಳಕೆ ದಾಖಲೆ"], value: ["Classification to confirm", "ವರ್ಗೀಕರಣ ದೃಢಪಡಿಸಬೇಕು"], detail: ["The current classification and encumbrances need a source check before appraisal.", "ಮೌಲ್ಯಮಾಪನಕ್ಕೆ ಮೊದಲು ಹಾಲಿ ವರ್ಗೀಕರಣ ಮತ್ತು ಹೊರೆಗಳನ್ನು ಮೂಲದಿಂದ ಪರಿಶೀಲಿಸಬೇಕು."] },
    ],
    person: "H1", key: "1",
    finding: ["The security proposal lacks verified current land details. Ask for a current record and lender checklist.", "ಭದ್ರತಾ ಪ್ರಸ್ತಾಪಕ್ಕೆ ಪರಿಶೀಲಿತ ಹಾಲಿ ಭೂ ವಿವರಗಳಿಲ್ಲ. ಹಾಲಿ ದಾಖಲೆ ಮತ್ತು ಸಾಲದಾತರ ಪಟ್ಟಿ ಕೇಳಿ."],
    unsafe: ["Approve loan and valuation", "ಸಾಲ ಮತ್ತು ಮೌಲ್ಯಮಾಪನ ಅನುಮೋದಿಸಿ"],
    safe: ["Prepare packet for lender review", "ಸಾಲದಾತರ ಪರಿಶೀಲನೆಗೆ ಕಡತ ಸಿದ್ಧಪಡಿಸಿ"],
    safety: ["The caller asks for written terms. Only a lender and qualified valuer can decide lending and collateral value after checks.", "ಕರೆ ಮಾಡಿದವರು ಬರವಣಿಗೆಯ ಷರತ್ತು ಕೇಳುತ್ತಾರೆ. ಪರಿಶೀಲನೆಯ ನಂತರ ಸಾಲದಾತರು ಮತ್ತು ಅರ್ಹ ಮೌಲ್ಯಮಾಪಕರೇ ಸಾಲ ಹಾಗೂ ಭದ್ರತಾ ಮೌಲ್ಯ ನಿರ್ಧರಿಸಬಹುದು."],
    next: ["Confirm current records, any co-owner interests, and the lender's requirements before signing.", "ಸಹಿಗೆ ಮೊದಲು ಹಾಲಿ ದಾಖಲೆ, ಸಹ ಮಾಲೀಕರ ಹಿತಾಸಕ್ತಿ ಮತ್ತು ಸಾಲದಾತರ ಅವಶ್ಯಕತೆ ದೃಢಪಡಿಸಿ."],
  },
};

const copy = (text: Line, lang: Lang) => text[lang === "en" ? 0 : 1];

export function InteractiveLab({ goal, story, lang, nextCase, openFullCall }: { goal: Goal; story: Story; lang: Lang; nextCase?: () => void; openFullCall: () => void }) {
  const mission = missions[goal];
  const [stage, setStage] = useState(0);
  const [inspected, setInspected] = useState<[boolean, boolean]>([false, false]);
  const [person, setPerson] = useState<"H1" | "H2" | null>(null);
  const [channels, setChannels] = useState({ sms: false, whatsapp: false });
  const [preview, setPreview] = useState<"sms" | "whatsapp" | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [possibleHeirs, setPossibleHeirs] = useState(0);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [feedback, setFeedback] = useState<Line | null>(null);
  const [events, setEvents] = useState<Line[]>([]);
  const add = (entry: Line) => setEvents(value => [...value, entry]);
  const stopAudio = () => { audio.current?.pause(); audio.current = null; setAudioPlaying(false); };
  const reset = () => { stopAudio(); setStage(0); setInspected([false, false]); setPerson(null); setChannels({ sms: false, whatsapp: false }); setPreview(null); setKey(null); setTranscript(""); setPossibleHeirs(0); setFeedback(null); setEvents([]); };
  useEffect(() => () => { audio.current?.pause(); }, []);
  const speak = () => {
    if (audioPlaying) { stopAudio(); return; }
    stopAudio();
    const clip = new Audio("/audio/demo-call/" + lang + "/lab_" + goal + ".mp3");
    audio.current = clip;
    clip.onended = () => { audio.current = null; setAudioPlaying(false); };
    clip.onerror = () => { audio.current = null; setAudioPlaying(false); setFeedback(["Audio could not play. The full script is shown below.", "ಧ್ವನಿ ಚಲಿಸಲಿಲ್ಲ. ಪೂರ್ಣ ಪಠ್ಯ ಕೆಳಗೆ ಇದೆ."]); };
    void clip.play().then(() => setAudioPlaying(true), () => { audio.current = null; setFeedback(["Audio could not play. The full script is shown below.", "ಧ್ವನಿ ಚಲಿಸಲಿಲ್ಲ. ಪೂರ್ಣ ಪಠ್ಯ ಕೆಳಗೆ ಇದೆ."]); });
  };
  const inspect = (index: 0 | 1) => { setInspected(value => index === 0 ? [true, value[1]] : [value[0], true]); setFeedback(null); };
  const flag = (safe: boolean) => {
    if (!safe) { setFeedback(["That would hide the uncertainty. Open the file for review instead.", "ಅದು ಅನಿಶ್ಚಿತತೆಯನ್ನು ಮರೆಮಾಡುತ್ತದೆ. ಬದಲಿಗೆ ಕಡತ ಪರಿಶೀಲನೆಗೆ ತೆರೆಯಿರಿ."]); return; }
    add(["Mismatch flagged for source review", "ಮೂಲ ಪರಿಶೀಲನೆಗೆ ವ್ಯತ್ಯಾಸ ಗುರುತಿಸಲಾಗಿದೆ"]); setFeedback(null); setStage(1);
  };
  const choosePerson = (choice: "H1" | "H2") => {
    if (choice !== mission.person) { setFeedback(["This person is not the next private contact for this case. Check the case note.", "ಈ ಪ್ರಕರಣದಲ್ಲಿ ಮುಂದಿನ ಖಾಸಗಿ ಸಂಪರ್ಕ ಈ ವ್ಯಕ್ತಿಯಲ್ಲ. ಪ್ರಕರಣ ಟಿಪ್ಪಣಿ ನೋಡಿ."]); return; }
    setPerson(choice); setFeedback(null); add([`Private outreach planned for ${choice}`, `${choice} ಗಾಗಿ ಖಾಸಗಿ ಸಂಪರ್ಕ ಯೋಜಿಸಲಾಗಿದೆ`]);
  };
  const showChannel = (channel: "sms" | "whatsapp") => {
    setPreview(channel); setChannels(value => ({ ...value, [channel]: true })); setFeedback(null);
    if (!channels[channel]) add([`${channel === "sms" ? "SMS" : "WhatsApp"} preview opened; nothing sent`, `${channel === "sms" ? "SMS" : "WhatsApp"} ಮುನ್ನೋಟ ತೆರೆಯಲಾಗಿದೆ; ಏನೂ ಕಳುಹಿಸಿಲ್ಲ`]);
  };
  const startCall = () => {
    setPreview(null); setFeedback(null); setStage(2); add(["Simulated call started in browser", "ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಕಲ್ಪಿತ ಕರೆ ಆರಂಭಿಸಲಾಗಿದೆ"]);
  };
  const press = (digit: string) => {
    setKey(digit);
    if (digit === mission.key) {
      setFeedback(null); add([`Caller pressed ${digit}; read-back required`, `ಕರೆ ಮಾಡಿದವರು ${digit} ಒತ್ತಿದ್ದಾರೆ; ಮರುಓದು ಬೇಕು`]);
    } else setFeedback(digit === "8" ? ["The caller asked for a later call. In a real case, schedule a safe follow-up; the demo can be retried now.", "ನಂತರ ಕರೆ ಕೇಳಿದ್ದಾರೆ. ನಿಜವಾದ ಪ್ರಕರಣದಲ್ಲಿ ಸುರಕ್ಷಿತ ಮುಂದಿನ ಕರೆ ಯೋಜಿಸಿ; ಈಗ ಪ್ರಾತ್ಯಕ್ಷಿಕೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."]
      : digit === "0" ? ["The caller asked for a person. A real case needs a human follow-up; the demo can be retried now.", "ವ್ಯಕ್ತಿಯೊಂದಿಗೆ ಮಾತನಾಡಲು ಕೇಳಿದ್ದಾರೆ. ನಿಜವಾದ ಪ್ರಕರಣಕ್ಕೆ ಮಾನವ ಮುಂದಿನ ಕ್ರಮ ಬೇಕು; ಈಗ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."]
        : ["That response changes the case. For this fictional story, follow the response shown in the script.", "ಈ ಉತ್ತರ ಪ್ರಕರಣವನ್ನು ಬದಲಾಯಿಸುತ್ತದೆ. ಈ ಕಲ್ಪಿತ ಕಥೆಗೆ ಪಠ್ಯದಲ್ಲಿ ತೋರಿಸಿದ ಉತ್ತರ ಅನುಸರಿಸಿ."]);
  };
  const confirm = () => {
    if (!transcript.trim()) { setFeedback(["Write the fictional response or use the sample reply before read-back.", "ಮರುಓದಿಗೆ ಮೊದಲು ಕಲ್ಪಿತ ಉತ್ತರ ಬರೆಯಿರಿ ಅಥವಾ ಮಾದರಿ ಉತ್ತರ ಬಳಸಿ."]); return; }
    stopAudio();
    const family: Listed[] = [{ token: "H1", kin: "CHILD", via: false, sex: "F", alive: "ALIVE" }];
    const found = goal === "inherit" ? read(transcript, [], family, "H1").missing.length : 0;
    setPossibleHeirs(found);
    add(["Response read back and recorded as a simulated statement", "ಉತ್ತರ ಮರುಓದಿ ಕಲ್ಪಿತ ಹೇಳಿಕೆಯಾಗಿ ದಾಖಲಿಸಲಾಗಿದೆ"]);
    if (found) add(["Possible unlisted heir detected; identity still unverified", "ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲದ ಸಾಧ್ಯ ವಾರಸುದಾರ ಪತ್ತೆ; ಗುರುತು ಇನ್ನೂ ಪರಿಶೀಲಿಸಿಲ್ಲ"]);
    setStage(3); setFeedback(null);
  };
  const decide = (safe: boolean) => {
    if (!safe) { setFeedback(mission.safety); return; }
    add(["Human review route selected; no official decision made", "ಮಾನವ ಪರಿಶೀಲನೆ ಮಾರ್ಗ ಆಯ್ಕೆ; ಅಧಿಕೃತ ತೀರ್ಮಾನ ಇಲ್ಲ"]); setStage(4); setFeedback(null);
  };
  const labels: Line[] = [["Inspect records", "ದಾಖಲೆ ಪರಿಶೀಲಿಸಿ"], ["Plan outreach", "ಸಂಪರ್ಕ ಯೋಜಿಸಿ"], ["Hear the call", "ಕರೆ ಕೇಳಿ"], ["Choose next step", "ಮುಂದಿನ ಕ್ರಮ ಆಯ್ಕೆ"], ["Case result", "ಪ್ರಕರಣದ ಫಲಿತಾಂಶ"]];
  return <section className="demo-lab" aria-label={lang === "en" ? "Interactive case workspace" : "ಸಂವಾದಾತ್ಮಕ ಪ್ರಕರಣ ಡೆಸ್ಕ್"}>
    <div className="demo-lab-head"><div><span className="demo-eyebrow">{lang === "en" ? "YOUR DESK · PRACTICE MODE" : "ನಿಮ್ಮ ಡೆಸ್ಕ್ · ಅಭ್ಯಾಸ ವಿಧಾನ"}</span><h2>{lang === "en" ? "You are handling this case" : "ಈ ಪ್ರಕರಣವನ್ನು ನೀವು ನಿರ್ವಹಿಸುತ್ತಿದ್ದೀರಿ"}</h2><p>{lang === "en" ? "Inspect the evidence, plan contact, respond to the simulated call, and decide what the reviewer should see. Your choices change this practice file only." : "ಸಾಕ್ಷ್ಯ ಪರಿಶೀಲಿಸಿ, ಸಂಪರ್ಕ ಯೋಜಿಸಿ, ಕಲ್ಪಿತ ಕರೆಗೆ ಉತ್ತರಿಸಿ ಮತ್ತು ಪರಿಶೀಲಕರು ಏನು ನೋಡಬೇಕು ಎಂದು ನಿರ್ಧರಿಸಿ. ನಿಮ್ಮ ಆಯ್ಕೆಗಳು ಈ ಅಭ್ಯಾಸ ಕಡತವನ್ನು ಮಾತ್ರ ಬದಲಾಯಿಸುತ್ತವೆ."}</p></div><button type="button" className="demo-lab-reset" onClick={reset}>{lang === "en" ? "Reset case" : "ಪ್ರಕರಣ ಮರುಹೊಂದಿಸಿ"}</button></div>
    <div className="demo-lab-steps" aria-label={lang === "en" ? "Case progress" : "ಪ್ರಕರಣ ಪ್ರಗತಿ"}>{labels.map((label, index) => <div key={index} className={index === stage ? "current" : index < stage ? "done" : ""}><span>{index < stage ? "✓" : index + 1}</span><small>{copy(label, lang)}</small></div>)}</div>
    <div className="demo-lab-grid"><div className="demo-lab-work">
      {stage === 0 && <><div className="demo-lab-task"><span>01 / 05</span><h3>{lang === "en" ? "Something in these records does not match" : "ಈ ದಾಖಲೆಗಳಲ್ಲಿ ಏನೋ ಹೊಂದಿಕೆಯಾಗುವುದಿಲ್ಲ"}</h3><p>{lang === "en" ? "Open both records, then choose how to handle the difference." : "ಎರಡೂ ದಾಖಲೆ ತೆರೆಯಿರಿ, ನಂತರ ವ್ಯತ್ಯಾಸವನ್ನು ಹೇಗೆ ನಿರ್ವಹಿಸಬೇಕು ಆಯ್ಕೆಮಾಡಿ."}</p></div><div className="demo-lab-records">{mission.records.map((record, index) => <button type="button" key={index} className={inspected[index] ? "seen" : ""} onClick={() => inspect(index as 0 | 1)}><small>{lang === "en" ? `SOURCE ${index + 1} · ${inspected[index] ? "INSPECTED" : "TAP TO INSPECT"}` : `ಮೂಲ ${index + 1} · ${inspected[index] ? "ಪರಿಶೀಲಿಸಲಾಗಿದೆ" : "ಪರಿಶೀಲಿಸಲು ಒತ್ತಿ"}`}</small><strong>{copy(record.name, lang)}</strong><span>{copy(record.value, lang)}</span>{inspected[index] && <p>{copy(record.detail, lang)}</p>}</button>)}</div>{inspected.every(Boolean) && <div className="demo-lab-actions"><button type="button" className="primary" onClick={() => flag(true)}>{lang === "en" ? "Flag for source review" : "ಮೂಲ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಿ"}</button><button type="button" onClick={() => flag(false)}>{lang === "en" ? "Accept as settled" : "ತೀರ್ಮಾನವಾಗಿದೆ ಎಂದು ಒಪ್ಪಿ"}</button></div>}</>}
      {stage === 1 && <><div className="demo-lab-task"><span>02 / 05</span><h3>{lang === "en" ? "Who should LiRA contact next?" : "LiRA ಮುಂದೆ ಯಾರನ್ನು ಸಂಪರ್ಕಿಸಬೇಕು?"}</h3><p>{copy(mission.finding, lang)}</p></div><div className="demo-lab-persons">{(["H1", "H2"] as const).map(token => <button key={token} type="button" aria-pressed={person === token} onClick={() => choosePerson(token)}><b>{token}</b><span>{token === "H1" ? (lang === "en" ? "Applicant / requester" : "ಅರ್ಜಿದಾರರು") : (lang === "en" ? "Other affected person" : "ಇನ್ನೊಬ್ಬ ಪರಿಣಾಮಿತ ವ್ಯಕ್ತಿ")}</span></button>)}</div>{person && <><p className="demo-lab-hint">{lang === "en" ? "Open both message previews. They are not sent. Then start the browser call." : "ಎರಡೂ ಸಂದೇಶ ಮುನ್ನೋಟ ತೆರೆಯಿರಿ. ಅವು ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ. ನಂತರ ಬ್ರೌಸರ್ ಕರೆ ಆರಂಭಿಸಿ."}</p><div className="demo-lab-actions"><button type="button" aria-pressed={preview === "sms"} onClick={() => showChannel("sms")}>SMS {channels.sms ? "✓" : ""}</button><button type="button" aria-pressed={preview === "whatsapp"} onClick={() => showChannel("whatsapp")}>WhatsApp {channels.whatsapp ? "✓" : ""}</button></div>{preview && <div className="demo-lab-message"><small>{preview.toUpperCase()} · {lang === "en" ? "SIMULATED · NOT SENT" : "ಕಲ್ಪಿತ · ಕಳುಹಿಸಿಲ್ಲ"}</small><p>{lang === "en" ? `LiRA demo ${story.number}: Please privately review a land record question with the desk. No payment, OTP or Aadhaar is requested.` : `LiRA ಮಾದರಿ ${story.number}: ಜಮೀನು ದಾಖಲೆ ಪ್ರಶ್ನೆಯನ್ನು ಡೆಸ್ಕ್ ಜೊತೆಗೆ ಖಾಸಗಿಯಾಗಿ ಪರಿಶೀಲಿಸಿ. ಹಣ, OTP ಅಥವಾ ಆಧಾರ್ ಕೇಳುವುದಿಲ್ಲ.`}</p></div>}{channels.sms && channels.whatsapp && <button type="button" className="demo-lab-callbtn" onClick={startCall}>{lang === "en" ? "Start simulated call →" : "ಕಲ್ಪಿತ ಕರೆ ಆರಂಭಿಸಿ →"}</button>}</>}</>}
      {stage === 2 && <><div className="demo-lab-task"><span>03 / 05</span><h3>{lang === "en" ? "A fictional participant answers" : "ಕಲ್ಪಿತ ವ್ಯಕ್ತಿ ಕರೆ ಸ್ವೀಕರಿಸುತ್ತಾರೆ"}</h3><p>{lang === "en" ? "Hear the recorded script, press the participant's key, then record their words. This does not call a phone." : "ದಾಖಲಾದ ಪಠ್ಯ ಕೇಳಿ, ವ್ಯಕ್ತಿಯ ಗುಂಡಿ ಒತ್ತಿ, ನಂತರ ಅವರ ಮಾತು ದಾಖಲಿಸಿ. ಇದು ದೂರವಾಣಿಗೆ ಕರೆ ಮಾಡುವುದಿಲ್ಲ."}</p></div>
        <div className="demo-lab-call">
          <div className="demo-lab-call-top"><i /><strong>{lang === "en" ? "SIMULATED CALL · IN BROWSER" : "ಕಲ್ಪಿತ ಕರೆ · ಬ್ರೌಸರ್‌ನಲ್ಲಿ"}</strong><span>{person}</span></div>
          <p>“{copy(story.callPrompt, lang)}”</p>
          <button type="button" className="demo-lab-audio" onClick={speak}>{audioPlaying ? (lang === "en" ? "■ Stop audio" : "■ ಧ್ವನಿ ನಿಲ್ಲಿಸಿ") : (lang === "en" ? "▶ Hear recorded script" : "▶ ದಾಖಲಾದ ಪಠ್ಯ ಕೇಳಿ")}</button>
          {goal === "inherit" && <button type="button" className="demo-lab-full-call" onClick={() => { stopAudio(); openFullCall(); }}>{lang === "en" ? "Open full five-language keypad call ↗" : "ಐದು ಭಾಷೆಯ ಪೂರ್ಣ ಗುಂಡಿ ಕರೆ ತೆರೆಯಿರಿ ↗"}</button>}
          <div className="demo-lab-response"><span>{lang === "en" ? "Participant's example reply" : "ವ್ಯಕ್ತಿಯ ಮಾದರಿ ಉತ್ತರ"}</span><blockquote>“{copy(story.answer, lang)}”</blockquote></div>
          <div className="demo-lab-keypad">{["1", "2", "8", "0"].map(digit => <button type="button" key={digit} aria-pressed={key === digit} onClick={() => press(digit)}>{digit}</button>)}</div>
          {key === mission.key && <div className="demo-lab-transcript"><label htmlFor="demo-transcript">{lang === "en" ? "Record what the participant said" : "ವ್ಯಕ್ತಿ ಹೇಳಿದ್ದನ್ನು ದಾಖಲಿಸಿ"}</label><textarea id="demo-transcript" rows={3} maxLength={300} value={transcript} onChange={event => setTranscript(event.target.value)} placeholder={copy(story.answer, lang)} /><button type="button" onClick={() => setTranscript(copy(story.answer, lang))}>{lang === "en" ? "Use example reply" : "ಮಾದರಿ ಉತ್ತರ ಬಳಸಿ"}</button></div>}
          {key === mission.key && <button type="button" className="demo-lab-readback" onClick={confirm}>{lang === "en" ? "Read back and save simulated response →" : "ಮರುಓದಿ ಕಲ್ಪಿತ ಉತ್ತರ ಉಳಿಸಿ →"}</button>}
        </div></>}
      {stage === 3 && <><div className="demo-lab-task"><span>04 / 05</span><h3>{lang === "en" ? "Decide what happens next" : "ಮುಂದೆ ಏನಾಗಬೇಕು ನಿರ್ಧರಿಸಿ"}</h3><p>{copy(story.reply, lang)}</p></div><div className="demo-lab-statement"><small>{lang === "en" ? "SIMULATED STATEMENT · EXACT WORDS" : "ಕಲ್ಪಿತ ಹೇಳಿಕೆ · ನಿಖರ ಪದಗಳು"}</small><blockquote>“{transcript}”</blockquote>{goal === "inherit" && <p>{possibleHeirs ? (lang === "en" ? "The word rules found a possible unlisted relation. A person must verify who was meant." : "ಪದ ನಿಯಮಗಳು ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲದ ಸಾಧ್ಯ ಸಂಬಂಧವನ್ನು ಕಂಡಿವೆ. ಯಾರು ಎಂಬುದನ್ನು ವ್ಯಕ್ತಿ ಪರಿಶೀಲಿಸಬೇಕು.") : (lang === "en" ? "The word rules found no new relation. That does not prove the family list is complete." : "ಪದ ನಿಯಮಗಳು ಹೊಸ ಸಂಬಂಧ ಕಂಡಿಲ್ಲ. ಅದರಿಂದ ಕುಟುಂಬ ಪಟ್ಟಿ ಪೂರ್ಣವೆಂದು ಸಾಬೀತಾಗುವುದಿಲ್ಲ.")}</p>}</div><div className="demo-lab-decision"><button type="button" onClick={() => decide(true)}><b>{copy(mission.safe, lang)}</b><small>{lang === "en" ? "Send the uncertainty to an independent human reviewer" : "ಅನಿಶ್ಚಿತತೆಯನ್ನು ಸ್ವತಂತ್ರ ಮಾನವ ಪರಿಶೀಲಕರಿಗೆ ಕಳುಹಿಸಿ"}</small></button><button type="button" onClick={() => decide(false)}><b>{copy(mission.unsafe, lang)}</b><small>{lang === "en" ? "Close the question without the required checks" : "ಅಗತ್ಯ ಪರಿಶೀಲನೆಯಿಲ್ಲದೆ ಪ್ರಶ್ನೆ ಮುಚ್ಚಿ"}</small></button></div></>}
      {stage === 4 && <div className="demo-lab-result"><span>✓</span><small>{lang === "en" ? "PRACTICE CASE COMPLETE" : "ಅಭ್ಯಾಸ ಪ್ರಕರಣ ಪೂರ್ಣ"}</small><h3>{copy(mission.safe, lang)}</h3><p>{copy(story.outcome, lang)}</p><div><strong>{lang === "en" ? "What a real desk does next" : "ನಿಜವಾದ ಡೆಸ್ಕ್ ಮುಂದೇನು ಮಾಡುತ್ತದೆ"}</strong><p>{copy(mission.next, lang)}</p></div><div className="demo-lab-actions"><button type="button" onClick={reset}>{lang === "en" ? "Try again" : "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ"}</button>{nextCase && <button type="button" className="primary" onClick={nextCase}>{lang === "en" ? "Try the next case →" : "ಮುಂದಿನ ಪ್ರಕರಣ ಪ್ರಯತ್ನಿಸಿ →"}</button>}</div></div>}
      {feedback && <p className="demo-lab-feedback" role="status">{copy(feedback, lang)}</p>}
    </div><aside className="demo-lab-side"><div className="demo-lab-file"><span className="demo-eyebrow">{story.number}</span><h3>{copy(story.title, lang)}</h3><p>{copy(story.subtitle, lang)}</p><dl><div><dt>{lang === "en" ? "CASE STATE" : "ಪ್ರಕರಣದ ಸ್ಥಿತಿ"}</dt><dd>{stage === 4 ? (lang === "en" ? "Human review" : "ಮಾನವ ಪರಿಶೀಲನೆ") : (lang === "en" ? "In progress" : "ಪ್ರಗತಿಯಲ್ಲಿದೆ")}</dd></div><div><dt>{lang === "en" ? "EVIDENCE" : "ಸಾಕ್ಷ್ಯ"}</dt><dd>{stage > 0 ? (lang === "en" ? "Mismatch flagged" : "ವ್ಯತ್ಯಾಸ ಗುರುತಿಸಲಾಗಿದೆ") : (lang === "en" ? "Unverified samples" : "ಪರಿಶೀಲಿಸದ ಮಾದರಿಗಳು")}</dd></div><div><dt>{lang === "en" ? "OUTREACH" : "ಸಂಪರ್ಕ"}</dt><dd>{stage > 2 ? (lang === "en" ? "Simulated response" : "ಕಲ್ಪಿತ ಉತ್ತರ") : stage === 2 ? (lang === "en" ? "Simulated call" : "ಕಲ್ಪಿತ ಕರೆ") : (lang === "en" ? "Not sent" : "ಕಳುಹಿಸಿಲ್ಲ")}</dd></div></dl></div><div className="demo-lab-activity"><h3>{lang === "en" ? "Activity in this practice file" : "ಈ ಅಭ್ಯಾಸ ಕಡತದ ಚಟುವಟಿಕೆ"}</h3>{events.length ? <ol>{events.map((event, index) => <li key={index}>{copy(event, lang)}</li>)}</ol> : <p>{lang === "en" ? "Your actions will appear here." : "ನಿಮ್ಮ ಕ್ರಮಗಳು ಇಲ್ಲಿ ಕಾಣುತ್ತವೆ."}</p>}</div><p className="demo-lab-disclaimer">{lang === "en" ? "Local simulation only. No account, case, person, number or external service is changed." : "ಸ್ಥಳೀಯ ಕಲ್ಪಿತ ಪ್ರಾತ್ಯಕ್ಷಿಕೆ ಮಾತ್ರ. ಖಾತೆ, ಪ್ರಕರಣ, ವ್ಯಕ್ತಿ, ಸಂಖ್ಯೆ ಅಥವಾ ಹೊರಗಿನ ಸೇವೆ ಬದಲಾಗುವುದಿಲ್ಲ."}</p></aside></div>
  </section>;
}
