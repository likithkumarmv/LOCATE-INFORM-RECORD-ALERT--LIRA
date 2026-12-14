/** The papers a family carries: an inheritance application with its family tree, a partition proposal, and the dispute diary. */
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { disputeSteps } from "../../packages/domain/v2/paperwork.js";
import { session, type Person } from "./api";
import type { Case } from "./case";
import { Badge, Button, Card, Field, Form, Select, useText } from "./ui";

const is = (...roles: string[]) => roles.includes(session!.role);
type Write = (path: string, body: unknown) => Promise<unknown>;

function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const { t } = useText();
  return createPortal(<div className="sheet" role="dialog" aria-label={title}>
    <div className="row noprint"><Button onClick={() => print()}>{t("print")}</Button><Button kind="quiet" onClick={close}>{t("closeSheet")}</Button></div>
    <p className="banner">{t("PRIVATE_BANNER")}</p><h1>{title}</h1>{children}</div>, document.body);
}

/** Names are typed here, kept only in this browser window, and never sent to the server. */
export function InheritanceApplication({ kase, data }: { kase: Case; data: any }) {
  const { t } = useText();
  const [words, setWords] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const mh = data.jurisdiction.state === "MH";
  const box = (name: string, label: string, given = "") => <Field key={name} label={label}><input autoComplete="off" maxLength={80} value={words[name] ?? given} onChange={event => setWords({ ...words, [name]: event.target.value })} /></Field>;
  const val = (name: string, given = "") => words[name] || given || "____________";
  const village: string = data.parcel?.village ?? "", survey: string = data.parcel ? data.parcel.surveyNumber + "/" + data.parcel.hissaNumber : "";
  const tree = (parent?: string): ReactNode => {
    const kids = kase.people.filter((person: Person) => person.relation.via === parent);
    return kids.length ? <ul>{kids.map((person: Person) => <li key={person.id}>{val(person.displayToken)} — {t(person.relation.kin)} · {t(person.alive)}{tree(person.id)}</li>)}</ul> : null;
  };
  const paper = (code: string) => mh && t("mh_" + code) !== "mh_" + code ? t("mh_" + code) : t(code);
  return <Card title={t("applyTitle")}>
    <p className="notice">{t("applyNote")}</p>
    <div className="grid">{box("dead", "deadPerson")}{box("when", "dateOfDeath")}{box("me", "applicantName")}{box("address", "applicantAddress")}{box("village", "village", village)}{box("survey", "surveyNumber", survey)}
      {kase.people.map((person: Person) => <span key={person.id}>{box(person.displayToken, person.displayToken + " · " + t(person.relation.kin))}</span>)}</div>
    <Button disabled={!kase.people.length} onClick={() => setOpen(true)}>{t("makePages")}</Button>
    {open && <Sheet title={t(mh ? "applyHeadingMh" : "applyHeading")} close={() => setOpen(false)}>
      <p>{t("applyTo")} {t(mh ? "mh_OFFICE_VA" : "OFFICE_VA")}, {val("village", village)}</p>
      <p>{t("applyBody")}</p>
      <p>{t("applicantName")}: <strong>{val("me")}</strong> · {t("applicantAddress")}: {val("address")}</p>
      <p>{t("deadPerson")}: <strong>{val("dead")}</strong> · {t("dateOfDeath")}: {val("when")} · {t("surveyNumber")}: {val("survey", survey)}</p>
      <table><thead><tr><th>#</th><th>{t("heirName")}</th><th>{t("relation")}</th><th>{t("aliveOrNot")}</th><th>{t("ageLabel")}</th><th>{t("signature")}</th></tr></thead>
        <tbody>{kase.people.map((person: Person, i: number) => <tr key={person.id}><td>{i + 1}</td><td>{val(person.displayToken)}{person.minor && <> ({t("minorSigns")})</>}</td><td>{t(person.relation.kin)}</td><td>{t(person.alive)}</td><td /><td /></tr>)}</tbody></table>
      <h2>{t("familyTree")}</h2><p><strong>{val("dead")}</strong></p>{tree(undefined)}
      <h2>{t("enclosures")}</h2><ul>{["deathCertificate", "treeAttestation", "heirIdsSeen", "signedRtc"].map(code => <li key={code}>{paper(code)}</li>)}</ul>
      <p>{t("applyDeclare")}</p><p>{t("signature")}: ______________ · {t("dateLabel")}: ____________</p>
      <p><strong>{t("applyNotFiled")}</strong></p>
    </Sheet>}
  </Card>;
}

/** What happens after "I object": the paper that actually files it, written in her words, names kept in this window only. */
export function ObjectionLetter({ village = "", survey = "" }: { village?: string; survey?: string }) {
  const { t } = useText();
  const [words, setWords] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const val = (name: string) => words[name] || "____________";
  return <Card title={t("objectTitle")}>
    <p className="notice notice-warn">{t("objectNote")}</p>
    <div className="grid">{[["me", "applicantName"], ["address", "applicantAddress"], ["relation", "relation"], ["dead", "deadPerson"], ["mutation", "mutationNo"], ["place", "talukHobli"], ["notice", "noticeDate"], ["reason", "objectReason"]].map(([name, label]) =>
      <Field key={name} label={label!}><input autoComplete="off" maxLength={160} value={words[name!] ?? ""} onChange={event => setWords({ ...words, [name!]: event.target.value })} /></Field>)}</div>
    <Button onClick={() => setOpen(true)}>{t("objectMake")}</Button>
    {open && <Sheet title={t("objectHeading")} close={() => setOpen(false)}>
      <p>{t("applyTo")} {t("objectOffice")}</p>
      <p>{t("applicantName")}: <strong>{val("me")}</strong> · {t("relation")}: {val("relation")}</p>
      <p>{t("deadPerson")}: <strong>{val("dead")}</strong> · {t("village")}: {village || "____________"} · {t("surveyNumber")}: {survey || "____________"}</p>
      <p>{t("applicantAddress")}: {val("address")}</p>
      <p>{t("mutationNo")}: {val("mutation")} · {t("talukHobli")}: {val("place")} · {t("noticeDate")}: {val("notice")}</p>
      <p>{t("enclosures")}: {t("objectEnclose")}</p>
      <p>{t("objectBody")}</p><p>{t("objectReason")}: {val("reason")}</p>
      <p>{t("objectAsk")}</p>
      <p>{t("signature")}: ______________ · {t("dateLabel")}: ____________</p>
      <p><strong>{t("objectKeep")}</strong></p>
    </Sheet>}
  </Card>;
}

export function PartitionCard({ kase, data, write }: { kase: Case; data: any; write: Write }) {
  const { t } = useText();
  const [open, setOpen] = useState(false);
  const living = kase.people.filter((person: Person) => person.alive === "ALIVE"), saved = data.partition, check = saved?.check;
  const of = (token: string) => saved?.parts.find((part: any) => part.token === token);
  const extent = (guntas: number) => Math.floor(guntas / 40) + " " + t("acres") + " " + +(guntas % 40).toFixed(2) + " " + t("guntas");
  if (!data.landGuntas) return null;
  const rows = <table><thead><tr><th>{t("heirName")}</th><th>{t("partSize")}</th><th>{t("partWhere")}</th></tr></thead><tbody>{(saved?.parts ?? []).map((part: any) => <tr key={part.token}><td>{part.token}</td><td>{extent(part.guntas)}</td><td>{part.where}</td></tr>)}</tbody></table>;
  const warnings = check && <ul className="warns">{check.without.length > 0 && <li>{t("partNone")}: {check.without.join(", ")}</li>}{check.minors.length > 0 && <li>{t("partMinor")}: {check.minors.join(", ")}</li>}{data.dispute && <li>{t("partDisputed")}</li>}</ul>;
  return <Card title={t("partitionTitle")}>
    <p className="muted">{t("partitionIntro")} {t("totalLand")}: <strong>{extent(data.landGuntas)}</strong></p>
    {check && <p><Badge tone={check.leftGuntas === 0 ? "ok" : "warn"}>{t("partPlanned")}: {extent(check.plannedGuntas)} · {t("partLeft")}: {extent(Math.max(0, check.leftGuntas))}</Badge></p>}
    {saved && <div><strong>Reported cultivation arrangement</strong><p className="muted">Proportional area only. This does not show measured boundaries, legal shares or an official subdivision.</p>
      <div className="row" role="img" aria-label="Reported parts by area, without mapped boundaries" style={{ gap: 0, width: "100%", minHeight: 40, border: "1px solid currentColor", overflow: "hidden", borderRadius: 8 }}>
        {saved.parts.map((part: any, index: number) => <div key={part.token} style={{ width: Math.max(0, Math.min(100, part.guntas / data.landGuntas * 100)) + "%", background: ["#b7dcca", "#d6c787", "#b4c8df", "#d8b8ba"][index % 4], color: "#153c33", minHeight: 40, textAlign: "center" }}>{part.token}</div>)}
      </div></div>}
    {warnings}
    {is("OPERATOR", "REVIEWER") && <details><summary>{t("save")}</summary><Form busy={kase.busy} submit="save" onSubmit={values => write("/partition", { parts: living.flatMap((person: Person) => {
      const guntas = Number(values["pa" + person.displayToken] ?? 0) * 40 + Number(values["pg" + person.displayToken] ?? 0);
      return guntas > 0 ? [{ token: person.displayToken, guntas, where: values["pw" + person.displayToken] ?? "" }] : []; }) })}>
      {living.map((person: Person) => { const part = of(person.displayToken); return <fieldset key={person.id}><legend>{person.displayToken} · {t(person.relation.kin)}</legend>
        <Field label="acres"><input name={"pa" + person.displayToken} type="number" min={0} defaultValue={part ? Math.floor(part.guntas / 40) : ""} /></Field>
        <Field label="guntas"><input name={"pg" + person.displayToken} type="number" min={0} max={39.99} step="0.01" defaultValue={part ? +(part.guntas % 40).toFixed(2) : ""} /></Field>
        <Field label="partWhere"><input name={"pw" + person.displayToken} maxLength={80} defaultValue={part?.where} /></Field></fieldset>; })}
    </Form></details>}
    {saved && <Button kind="quiet" onClick={() => setOpen(true)}>{t("printSurveyor")}</Button>}
    {open && <Sheet title={t("partitionTitle")} close={() => setOpen(false)}>
      <p>{data.parcel && <>{data.parcel.village} · {data.parcel.surveyNumber}/{data.parcel.hissaNumber} · </>}{t("totalLand")}: {extent(data.landGuntas)}</p>{rows}{warnings}
      <p><strong>{t("partProposal")}</strong></p><p>{t("signature")}: {living.map((person: Person) => person.displayToken + " ________").join("   ")}</p></Sheet>}
  </Card>;
}

export function DisputeCard({ kase, data, write }: { kase: Case; data: any; write: Write }) {
  const { t } = useText();
  const dispute = data.dispute;
  const last = dispute?.log.at(-1);
  return <Card title={t("disputeTitle")} tone={dispute ? "bad" : undefined}>
    {dispute ? <>
      {dispute.days !== null && <p className="bigline">{t("openFor")} {dispute.days} {t("daysWord")}</p>}
      <p><strong>{t("nextIs")}</strong> {t(dispute.next)}</p>
      {last?.nextDate && <p className="notice notice-warn">{t("nextHearing")}: <strong>{last.nextDate}</strong></p>}
      <ol>{dispute.log.map((row: any) => <li key={row.id}>{row.date} · {t("ds_" + row.step)}{row.note && <> · {row.note}</>}</li>)}</ol>
    </> : <p className="muted">{t("noDispute")}</p>}
    {is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER") && <details><summary>{t("addStep")}</summary><Form busy={kase.busy} submit="save" onSubmit={values => write("/dispute", { step: values.step, date: values.date, note: values.note ?? "", ...(values.nextDate ? { nextDate: values.nextDate } : {}) })}>
      <Field label="whatHappened"><Select name="step" options={disputeSteps} label={code => t("ds_" + code)} /></Field>
      <Field label="dateLabel"><input name="date" type="date" required /></Field><Field label="nextHearing"><input name="nextDate" type="date" /></Field>
      <Field label="guestNote" wide><input name="note" maxLength={200} /></Field></Form></details>}
  </Card>;
}
