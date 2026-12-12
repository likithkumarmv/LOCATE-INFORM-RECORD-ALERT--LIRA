import { useState } from "react";
import { org, session, type CaseSummary, type Mutation, type Person, type Readiness } from "./api";
import { Badge, Button, Card, Check, Empty, Field, Form, go, Select, State, toneFor, day, useCases, useLoad, useSave, useText } from "./ui";

/** Readiness and heirs heard, fetched per row so the list appears at once. */
function RowStatus({ id }: { id: string }) {
  const { t } = useText();
  const ready = useLoad<Readiness>(org() + "/cases/" + id + "/readiness");
  const people = useLoad<{ items: Person[] }>(org() + "/cases/" + id + "/persons");
  const items = people.data?.items ?? [];
  return <>
    <td>{ready.data ? <Badge tone={toneFor(ready.data.state)}>{t(ready.data.state)}</Badge> : "…"}</td>
    <td>{people.data ? items.filter(person => person.heardAt).length + " / " + items.length : "…"}</td>
  </>;
}

function Intake({ close }: { close: () => void }) {
  const { t, lang } = useText();
  const { save, busy } = useSave();
  const [goal, setGoal] = useState("inherit");
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("AGRICULTURE");
  const free = goal === "borrow" && purpose === "AGRICULTURE" && Number(amount) > 0 && Number(amount) <= 200_000;
  return <Card title={t("newCase")} actions={<Button kind="quiet" onClick={close}>{t("cancel")}</Button>}>
    <Form busy={busy} submit="createCase" onSubmit={async values => {
      const made = await save<Mutation>(org() + "/cases", { goal, locale: values.locale ?? lang, locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1",
        ...(goal === "borrow" ? { lenderCode: "DEMO-COOP", loanPurpose: purpose, ...(Number(amount) > 0 ? { loanAmountPaise: String(Math.round(Number(amount) * 100)) } : {}) } : {}) });
      if (made) go("/case/" + made.id + "/" + (goal === "inherit" ? "family" : "overview"));
      return made;
    }}>
      <Field label="intakeGoal"><Select options={["inherit", "sell", "borrow"]} value={goal} onChange={setGoal} /></Field>
      <Field label="applicantLanguage"><Select name="locale" options={["kn", "en"]} /></Field>
      <Field label="village"><select name="locality"><option value="ka-demo">ka-demo</option></select></Field>
      {goal === "borrow" && <>
        <Field label="loanAmount"><input inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value.replace(/\D/g, ""))} required /></Field>
        <Field label="loanPurpose"><Select options={["AGRICULTURE", "OTHER"]} value={purpose} onChange={setPurpose} /></Field>
      </>}
      {free && <div className="notice notice-warn field-wide" role="alert">{t("noSecurity")}<Check name="other" label="otherReason" required /></div>}
      <p className="notice field-wide">{t("promise")}</p>
      <div className="field-wide"><Check name="consent" label="consent" required /></div>
    </Form>
  </Card>;
}

export function CasesPage() {
  const { t } = useText();
  const list = useCases();
  const [filter, setFilter] = useState("allCases");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const rows = list.data ?? [];
  const groups: Record<string, (row: CaseSummary) => boolean> = {
    allCases: () => true, inOutreach: row => row.stage === "OUTREACH", submitted: row => ["SUBMITTED_TO_VA", "WATCHING"].includes(row.stage), frozenCount: row => row.stage === "FROZEN",
  };
  const shown = rows.filter(groups[filter]!).filter(row => (row.id + " " + row.locality).toLowerCase().includes(query.toLowerCase()));
  return <div className="stack">
    <div className="row between"><h1>{t("navCases")}</h1>
      <div className="row">{session!.role === "OPERATOR" && <Button onClick={() => setCreating(true)}>+ {t("newCase")}</Button>}<Button kind="quiet" onClick={list.reload}>{t("refresh")}</Button></div></div>
    {creating && <Intake close={() => setCreating(false)} />}
    <div className="tiles">{Object.keys(groups).map(key => <button key={key} className="tile" aria-pressed={filter === key} onClick={() => setFilter(key)}>
      <span className="muted">{t(key === "allCases" ? "total" : key)}</span><strong>{rows.filter(groups[key]!).length}</strong></button>)}</div>
    <Card>
      <div className="form">
        <label className="field"><span>{t("search")}</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <Form submit="openById" onSubmit={values => { if (values.id) go("/case/" + values.id.trim()); }}><Field label="caseId"><input name="id" required /></Field></Form>
      </div>
      <State loading={list.loading} error={list.error} />
      {list.data && !shown.length && <Empty />}
      {shown.length > 0 && <div className="table"><table>
        <thead><tr>{["caseId", "village", "goal", "stage", "readiness", "heard", "updated"].map(head => <th key={head}>{t(head)}</th>)}</tr></thead>
        <tbody>{shown.map((row, index) => <tr key={row.id} className="click" onClick={() => go("/case/" + row.id)}>
          <td><a href={"#/case/" + row.id}><code>{row.id.slice(0, 13)}</code></a></td><td>{row.locality}</td><td>{t(row.goal)}</td>
          <td><Badge tone={row.stage === "FROZEN" ? "bad" : "info"}>{t(row.stage)}</Badge></td>
          {/* shortcut: per-row reads for the newest 12 only; add a summary endpoint when real volumes need it. */}
          {index < 12 ? <RowStatus id={row.id} /> : <><td>—</td><td>—</td></>}
          <td>{day(row.updatedAt)}</td></tr>)}</tbody>
      </table></div>}
    </Card>
  </div>;
}
