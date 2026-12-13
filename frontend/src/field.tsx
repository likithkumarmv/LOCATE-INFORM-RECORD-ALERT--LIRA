/** What people in the village actually said: the six field questions and who takes money from whom. */
import { org } from "./api";
import { Icon } from "./art";
import { Card, Field, Form, PageHead, Select, State, useLoad, useSave, useText } from "./ui";

const numbers = ["familiesAsked", "familiesInDeadName", "disputeMonths", "spentInr", "spentDays", "paidToReadRecordInr"];
const choices: [string, string[]][] = [
  ["stoppedBy", ["NO_DEATH_PAPER", "FAMILY_DISAGREES", "HEIR_AWAY", "COST", "DISTANCE", "DID_NOT_KNOW", "OTHER_REASON"]],
  ["worthDecidedBy", ["NEIGHBOURS", "BROKER", "GOVT_RATE", "DOCUMENT_WRITER", "OTHER_REASON"]],
  ["mismatch", ["NAMES", "EXTENTS", "BOUNDARIES"]],
  ["disputeSettledBy", ["ELDERS", "SURVEY_OFFICE", "REVENUE_COURT", "CIVIL_COURT", "UNSETTLED"]],
];

export function FieldPage() {
  const { t } = useText();
  const found = useLoad<any>(org() + "/field-notes");
  const { save, busy } = useSave(found.reload);
  const data = found.data;
  return <div className="stack"><PageHead icon={<Icon name="grievances" size={26} />} title={t("navField")} note={t("fieldIntro")}
    stats={data ? [[t("visits"), data.visits], [t("familiesAsked"), data.familiesAsked], [t("familiesInDeadName"), data.familiesInDeadName]] : []} />
    {data && data.readers.answers > 0 && <Card title={t("readersTitle")} tone="ok"><p><strong>{data.readers.answers}</strong> {t("readersAnswered")} · <strong>{data.readers.yes}</strong> {t("understoodYes")} · <strong>{data.readers.partly}</strong> {t("understoodPartly")} · {t("FAMILY")}: <strong>{data.readers.families}</strong></p></Card>}
    <div className="split"><Card title={t("recordVisit")}><Form busy={busy} submit="save" onSubmit={values => save(org() + "/field-notes", Object.fromEntries(Object.entries(values).map(([name, value]) => [name, numbers.includes(name) ? Number(value) : value])))}>
      <Field label="village"><input name="village" maxLength={80} required /></Field>
      <Field label="whoAnswered"><Select name="source" options={["FAMILY", "BANK_STAFF", "VILLAGE_ACCOUNTANT", "DOCUMENT_WRITER", "ADVOCATE"]} /></Field>
      {choices.map(([name, options]) => <Field key={name} label={name}><Select name={name} options={options} blank /></Field>)}
      {numbers.map(name => <Field key={name} label={name}><input name={name} type="number" min={0} /></Field>)}
      <Field label="bankAsks" wide><textarea name="bankAsks" maxLength={300} /></Field>
      <Field label="bankRefusal" wide><textarea name="bankRefusal" maxLength={300} /></Field>
    </Form></Card>
    <Card title={t("fieldFound")}>{!data ? <State loading={found.loading} error={found.error} /> : !data.visits ? <p className="muted">{t("noVisits")}</p> : <div className="stack">
      {choices.map(([name]) => Object.keys(data[name]).length > 0 && <div key={name}><h3>{t(name)}</h3><ul>{Object.entries(data[name] as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([code, n]) => <li key={code}>{t(code)}: <strong>{n}</strong></li>)}</ul></div>)}
      {([["disputeMonths", data.medianDisputeMonths], ["spentInr", data.medianSpentInr], ["spentDays", data.medianSpentDays], ["paidToReadRecordInr", data.medianPaidToReadInr]] as const).map(([name, value]) => value !== null && <p key={name}>{t(name)} ({t("median")}): <strong>{value}</strong></p>)}
      {([["bankAsks", data.bankAsks], ["bankRefusal", data.bankRefusals]] as const).map(([name, list]) => list.length > 0 && <div key={name}><h3>{t(name)}</h3><ul>{list.map((line: string, i: number) => <li key={i}>{line}</li>)}</ul></div>)}
    </div>}</Card></div>
  </div>;
}
