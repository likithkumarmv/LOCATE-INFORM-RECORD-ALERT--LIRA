/** Real reports, and for each one an honest answer: does LiRA catch it, prepare for it, only warn, or can it do nothing. */
import { useState } from "react";
import { realCases, situations, verdictOf, type RealCase, type Situation } from "../../packages/domain/v2/realCases.js";
import { Badge, Card, useText } from "./ui";

const tones = { CATCHES: "ok", PREPARES: "info", WARNS: "warn", CANNOT: "bad" } as const;
const verdicts = ["CATCHES", "PREPARES", "WARNS", "CANNOT"] as const;

export function CaseCard({ item }: { item: RealCase }) {
  const { t, lang } = useText();
  const main = situations[item.tags[0]!], verdict = verdictOf(item);
  return <article className="person">
    <div className="row between"><strong>{lang === "kn" ? main.kn : main.en}</strong><Badge tone={tones[verdict]}>{t("v_" + verdict)}</Badge></div>
    <p>{item.happened}</p><p className="muted">{item.handled}</p>
    <p><strong>LiRA:</strong> {lang === "kn" ? main.doesKn : main.doesEn}</p>
    <p className="muted">{item.place} · {t("t_" + item.type)} · <a href={item.url} target="_blank" rel="noreferrer">{t("sourceLink")} ↗</a></p>
  </article>;
}

export function RealCasesPage() {
  const { t, lang } = useText();
  const [only, setOnly] = useState("");
  const shown = only ? realCases.filter(item => verdictOf(item) === only) : realCases;
  return <div className="stack"><h1>{t("pubCases")}</h1><p>{t("casesIntro")}</p>
    <div className="tiles">{verdicts.map(verdict => <button key={verdict} type="button" className="tile" aria-pressed={only === verdict} onClick={() => setOnly(only === verdict ? "" : verdict)}>
      <span className="muted">{t("v_" + verdict)}</span><strong>{realCases.filter(item => verdictOf(item) === verdict).length}</strong></button>)}</div>
    <p className="muted">{realCases.length} {t("casesCount")}</p>
    <div className="grid">{shown.map(item => <CaseCard key={item.id} item={item} />)}</div>
    <Card title={t("kindsTitle")}><ul>{(Object.keys(situations) as Situation[]).map(code => <li key={code}>{lang === "kn" ? situations[code].kn : situations[code].en}: <strong>{t("v_" + situations[code].verdict)}</strong></li>)}</ul></Card>
    <p className="notice">{t("casesHonest")}</p>
  </div>;
}
