import { useEffect, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { Land } from "./land";
import { transition } from "./motion";
import { ShowcaseCases } from "./showcase";
import { org, session, type CaseSummary, type Mutation, type Person, type Readiness } from "./api";
import { Heirs, Icon } from "./art";
import { Badge, Button, Card, Check, Count, Empty, Field, Form, go, PageHead, Select, State, toneFor, day, useCases, useLoad, useSave, useText } from "./ui";

const lanes = ["DRAFT", "FAMILY", "OUTREACH", "SUBMIT", "FROZEN"] as const;
const laneOf = (stage: string) => stage === "FROZEN" ? "FROZEN" : stage === "DRAFT" ? "DRAFT" : stage === "OUTREACH" ? "OUTREACH" : ["SUBMITTED_TO_VA", "WATCHING"].includes(stage) ? "SUBMIT" : "FAMILY";
const laneName: Record<string, string> = { DRAFT: "DRAFT", FAMILY: "stepFamily", OUTREACH: "OUTREACH", SUBMIT: "submitted", FROZEN: "frozenCount" };

/** Heirs heard and readiness, fetched per card so the deck appears at once. */
function CaseStatus({ id }: { id: string }) {
  const { t } = useText();
  const ready = useLoad<Readiness>(org() + "/cases/" + id + "/readiness");
  const people = useLoad<{ items: Person[] }>(org() + "/cases/" + id + "/persons");
  const items = people.data?.items ?? [];
  const heard = items.filter(person => person.heardAt).length;
  return <>
    <div className="row between">
      {items.length ? <Heirs people={items} /> : <span className="muted">{people.data ? t("noFamily") : "…"}</span>}
      {items.length > 0 && <div className="ringmeter" style={{ "--p": (heard / items.length) * 100 } as CSSProperties} title={t("heard")}><span>{heard}/{items.length}</span></div>}
    </div>
    {ready.data && <div><Badge tone={toneFor(ready.data.state)}>{t(ready.data.state)}</Badge></div>}
  </>;
}

function CaseCard({ row, detail, delay, point }: { row: CaseSummary; detail: boolean; delay: number; point: (id: string) => void }) {
  const { t } = useText();
  return <a className={"casecard stage-" + laneOf(row.stage)} href={"#/case/" + row.id} onPointerEnter={() => point(row.id)} onPointerLeave={() => point("")} onFocus={() => point(row.id)} onBlur={() => point("")} style={{ animationDelay: Math.min(delay, 12) * 45 + "ms" }}>
    <div className="head"><div><h3>{t("file_" + row.goal)}</h3><code>{row.id.slice(0, 8)}</code></div><Badge tone={row.stage === "FROZEN" ? "bad" : "info"}>{t(row.stage)}</Badge></div>
    {/* shortcut: status reads for the first 12 cards only; add a summary endpoint when real volumes need it. */}
    {detail && <CaseStatus id={row.id} />}
    <span className="muted">{t("updated")} {day(row.updatedAt)}</span>
  </a>;
}

function Intake({ close }: { close: () => void }) {
  const { t, lang } = useText();
  const { save, busy } = useSave();
  const [goal, setGoal] = useState("inherit");
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("AGRICULTURE");
  const free = goal === "borrow" && purpose === "AGRICULTURE" && Number(amount) > 0 && Number(amount) <= 200_000;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="drawer" onClose={close} aria-label={t("newCase")}>
    <div className="card-head"><h2>{t("newCase")}</h2><Button kind="quiet" onClick={close}>{t("cancel")}</Button></div>
    <Form busy={busy} submit="createCase" onSubmit={async values => {
      const made = await save<Mutation>(org() + "/cases", { goal, locale: values.locale ?? lang, locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1",
        parcel: Object.fromEntries(["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"].map(name => [name, values["parcel_" + name]])),
        ...(goal === "borrow" ? { lenderCode: "DEMO-COOP", loanPurpose: purpose, ...(Number(amount) > 0 ? { loanAmountPaise: String(Math.round(Number(amount) * 100)) } : {}) } : {}) });
      if (made) go("/case/" + made.id + "/" + (goal === "inherit" ? "family" : "overview"));
      return made;
    }}>
      <Field label="intakeGoal"><Select options={["inherit", "sell", "borrow"]} value={goal} onChange={setGoal} /></Field>
      {["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"].map(name => <Field key={name} label={name}><input name={"parcel_" + name} maxLength={name.endsWith("Number") ? 20 : 60} required /></Field>)}
      <Field label="applicantLanguage"><Select name="locale" options={["kn", "en"]} /></Field>
      <Field label="pilotArea"><select name="locality"><option value="ka-demo">{t("pilotVillage")}</option></select></Field>
      {goal === "borrow" && <>
        <Field label="loanAmount"><input inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value.replace(/\D/g, ""))} required /></Field>
        <Field label="loanPurpose"><Select options={["AGRICULTURE", "OTHER"]} value={purpose} onChange={setPurpose} /></Field>
      </>}
      {free && <div className="notice notice-warn field-wide" role="alert">{t("noSecurity")}<Check name="other" label="otherReason" required /></div>}
      <p className="notice field-wide">{t("promise")}</p>
      <div className="field-wide"><Check name="consent" label="consent" required /></div>
    </Form>
  </dialog>;
}

/** What needs someone today, one plain line per file. */
function Today() {
  const { t } = useText();
  const found = useLoad<{ items: { id: string; goal: string; next: string; complete: boolean }[] }>(["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"].includes(session!.role) ? org() + "/today" : null);
  if (!found.data?.items.length) return null;
  return <Card title={t("todayTitle")}><ul className="today">{found.data.items.map(row => <li key={row.id}><button type="button" className="btn btn-quiet" onClick={() => go("/case/" + row.id)}>
    <strong>{row.id.slice(0, 8)}</strong> · {t("file_" + row.goal)} · {t(row.complete ? "fileDone" : row.next)}</button></li>)}</ul></Card>;
}

export function CasesPage() {
  const { t } = useText();
  const list = useCases();
  const [filter, setFilter] = useState("allCases");
  const [query, setQuery] = useState("");
  const [newest, setNewest] = useState(true);
  const [creating, setCreating] = useState(false);
  const [pointed, setPointed] = useState("");
  const [landOpen, setLandOpen] = useState(false);
  const [view, setView] = useState(localStorage.getItem("view") === "board" ? "board" : "cards");
  const show = (next: string) => { localStorage.setItem("view", next); transition(() => flushSync(() => setView(next))); };
  const rows = list.data ?? [];
  const groups: Record<string, (row: CaseSummary) => boolean> = {
    allCases: () => true, inOutreach: row => row.stage === "OUTREACH", submitted: row => ["SUBMITTED_TO_VA", "WATCHING"].includes(row.stage), frozenCount: row => row.stage === "FROZEN",
  };
  const shown = rows.filter(groups[filter]!).filter(row => (row.id + " " + t("file_" + row.goal) + " " + t(row.stage)).toLowerCase().includes(query.toLowerCase()));
  if (!newest) shown.reverse();
  return <div className="stack">
    <PageHead icon={<Icon name="cases" size={26} />} title={t("navCases")} note={t("casesNote")}>
      <Button kind="quiet" onClick={list.reload}>{t("refresh")}</Button>{session!.role === "OPERATOR" && <Button onClick={() => setCreating(true)}><Icon name="plus" />{t("newCase")}</Button>}</PageHead>
    {creating && <Intake close={() => setCreating(false)} />}
    <ShowcaseCases onPrepared={list.reload} />
    <Today />
    <div className="orbs">{Object.keys(groups).map(key => <button key={key} type="button" className={"orb orb-" + key} aria-pressed={filter === key} onClick={() => transition(() => flushSync(() => setFilter(key)))}>
      <Icon name={key === "allCases" ? "cases" : key === "inOutreach" ? "outreach" : key === "submitted" ? "submit" : "rights"} size={30} />
      <span className="muted">{t(key === "allCases" ? "total" : key)}</span><strong><Count to={rows.filter(groups[key]!).length} /></strong></button>)}</div>
    <div className="toolbar"><input type="search" aria-label={t("search")} placeholder={t("search")} value={query} onChange={event => setQuery(event.target.value)} />
      <span className="muted">{shown.length}</span><span className="grow" />
      <button type="button" className="btn btn-quiet" onClick={() => setLandOpen(value => !value)} aria-expanded={landOpen}>{t(landOpen ? "hideLandscape" : "viewLandscape")}</button>
      <button type="button" className="iconbtn" onClick={() => setNewest(!newest)}>{t("updated")} {newest ? "↓" : "↑"}</button>
      <div className="seg">{(["cards", "board"] as const).map(name => <button key={name} type="button" aria-pressed={view === name} onClick={() => show(name)}>
        <Icon name={name === "cards" ? "grid" : "board"} />{t(name === "cards" ? "viewCards" : "viewBoard")}</button>)}</div></div>
    {landOpen && list.data && <div className="realm night">
      <Land selected={pointed} center={t("pilotVillage")} onSelect={id => go("/case/" + id)} nodes={shown.slice(0, 12).map(row => ({ id: row.id, token: row.id.slice(0, 4), kin: row.stage, status: t(row.stage),
        tone: row.stage === "FROZEN" ? "bad" as const : row.stage === "OUTREACH" ? "warn" as const : row.stage === "DRAFT" ? "plain" as const : "ok" as const }))} />
      <p className="hint">{t("landHint")}</p>
    </div>}
    {list.loading && <div className="deck">{[1, 2, 3].map(n => <div key={n} className="skeleton" />)}</div>}
    {list.error && <State loading={false} error={list.error} />}
    {list.data && !shown.length && <Empty>{t(rows.length ? "empty" : "noCases")}</Empty>}
    {shown.length > 0 && (view === "cards"
      ? <div className="deck">{shown.map((row, index) => <CaseCard key={row.id} row={row} detail={index < 12} delay={index} point={setPointed} />)}</div>
      : <div className="board">{lanes.map(lane => {
        const inside = shown.filter(row => laneOf(row.stage) === lane);
        return <section key={lane} className="lane"><h2>{t(laneName[lane]!)}<span className="muted">{inside.length}</span></h2>
          {inside.map((row, index) => <CaseCard key={row.id} row={row} detail={shown.indexOf(row) < 12} delay={index} point={setPointed} />)}</section>;
      })}</div>)}
  </div>;
}
