/**
 * What a Karnataka land record says, column by column, and what to check. No sign-in, nothing sent anywhere.
 * Columns and figures: IIHS, "Evaluation of Quality of Land Records, Karnataka" (draft for discussion, 2024).
 */
import { useState } from "react";
import { DidYouUnderstand } from "./feedback";
import { speak } from "./speak";
import { Card, useText } from "./ui";

const columns = Array.from({ length: 13 }, (_, i) => "rtc" + (i + 1));
const checks = ["chkDead", "chkMany", "chkPart", "chkClean", "chkArea", "chkCourt"];
const routes = ["routeHeirs", "routeDivide", "routeGive"];
const mhParts = ["mhSeven", "mhTwelve", "mhOther", "mhEight", "mhFerfar", "mhUnits"];
const papersMet = ["paperMr", "paperAkarband", "paperTippan", "paperPhodi", "paper11e", "paperEc", "paperNotProof"];

export function LearnPage() {
  const { t, lang } = useText();
  const [yes, setYes] = useState<string[]>([]);
  const [mh, setMh] = useState(false);
  const read = (keys: string[]) => keys.length > 0 && <button type="button" className="btn btn-quiet" onClick={() => void speak(lang, keys, keys.map(t))}>♪ {t("trySpeak")}</button>;
  return <div className="stack"><h1>{t("pubLearn")}</h1><p>{t("learnIntro")}</p>
    <Card title={t("checkSelf")} actions={read(yes.map(name => name + "Then"))}>
      {checks.map(name => <label key={name} className="check"><input type="checkbox" checked={yes.includes(name)} onChange={event => setYes(event.target.checked ? [...yes, name] : yes.filter(item => item !== name))} /><span>{t(name)}</span></label>)}
      {yes.length > 0 && <ul className="warns">{yes.map(name => <li key={name}>{t(name + "Then")}</li>)}</ul>}
    </Card>
    <DidYouUnderstand page="learn" />
    <Card title={t(mh ? "mhTitle" : "columnsTitle")} actions={read(mh ? mhParts : columns)}><div className="row"><button type="button" className="chip" aria-pressed={!mh} onClick={() => setMh(false)}>{t("stateKa")}</button><button type="button" className="chip" aria-pressed={mh} onClick={() => setMh(true)}>{t("stateMh")}</button></div>
      <ol>{(mh ? mhParts : columns).map(name => <li key={name}>{t(name)}</li>)}</ol></Card>
    <Card title={t("otherPapers")} actions={read(papersMet)}><ul>{papersMet.map(name => <li key={name}>{t(name)}</li>)}</ul></Card>
    <Card title={t("routesTitle")} actions={read(routes)}><ul>{routes.map(name => <li key={name}>{t(name)}</li>)}</ul></Card>
    <Card title={t("costTitle")}><ul>{["costRtc", "costTime", "costFree", "costLoan"].map(name => <li key={name}>{t(name)}</li>)}</ul><p className="muted">{t("learnSource")}</p></Card>
  </div>;
}
