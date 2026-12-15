/** What people in the village actually said: the six field questions and who takes money from whom. */
import { org } from "./api";
import { Icon } from "./art";
import { Card, Field, Form, PageHead, Select, State, useLoad, useSave, useText } from "./ui";

const numbers = ["familiesAsked", "familiesInDeadName", "disputeMonths", "spentInr", "spentDays", "paidToReadRecordInr", "officeVisits", "lostWagesInr"];
const choices: [string, string[]][] = [
  ["stoppedBy", ["NO_DEATH_PAPER", "FAMILY_DISAGREES", "HEIR_AWAY", "COST", "DISTANCE", "DID_NOT_KNOW", "UNLINKED_ID", "INFORMAL_PARTITION", "OTHER_REASON"]],
  ["worthDecidedBy", ["NEIGHBOURS", "BROKER", "GOVT_RATE", "DOCUMENT_WRITER", "OTHER_REASON"]],
  ["mismatch", ["NAMES", "EXTENTS", "BOUNDARIES"]],
  ["disputeSettledBy", ["ELDERS", "SURVEY_OFFICE", "MEDIATION", "LOK_ADALAT", "REVENUE_COURT", "CIVIL_COURT", "UNSETTLED"]],
];

export function FieldPage() {
  const { t, lang } = useText();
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
      {numbers.filter(name => name !== "officeVisits" && name !== "lostWagesInr").map(name => <Field key={name} label={name}><input name={name} type="number" min={0} /></Field>)}
      <label className="field"><span>{lang === "en" ? "Number of office visits" : "ಕಚೇರಿ ಭೇಟಿಗಳ ಸಂಖ್ಯೆ"}</span><input name="officeVisits" type="number" min={0} max={10000} /></label>
      <label className="field"><span>{lang === "en" ? "Lost wages (₹)" : "ಕಳೆದುಕೊಂಡ ಕೂಲಿ (₹)"}</span><input name="lostWagesInr" type="number" min={0} max={10000000} /></label>
      <label className="field"><span>{lang === "en" ? "Institution type, if interviewed" : "ಸಂದರ್ಶಿಸಿದ ಸಂಸ್ಥೆಯ ಪ್ರಕಾರ"}</span><select name="institution" defaultValue=""><option value="">—</option><option value="PUBLIC_BANK">{lang === "en" ? "Public bank" : "ಸಾರ್ವಜನಿಕ ಬ್ಯಾಂಕ್"}</option><option value="REGIONAL_RURAL_BANK">{lang === "en" ? "Regional rural bank" : "ಪ್ರಾದೇಶಿಕ ಗ್ರಾಮೀಣ ಬ್ಯಾಂಕ್"}</option><option value="COOPERATIVE_BANK">{lang === "en" ? "Cooperative bank" : "ಸಹಕಾರಿ ಬ್ಯಾಂಕ್"}</option><option value="RURAL_NBFC">{lang === "en" ? "Rural NBFC" : "ಗ್ರಾಮೀಣ NBFC"}</option><option value="OTHER">{lang === "en" ? "Other" : "ಇತರೆ"}</option></select></label>
      <Field label="bankAsks" wide><textarea name="bankAsks" maxLength={300} /></Field>
      <Field label="bankRefusal" wide><textarea name="bankRefusal" maxLength={300} /></Field>
    </Form></Card>
    <Card title={t("fieldFound")}>{!data ? <State loading={found.loading} error={found.error} /> : !data.visits ? <p className="muted">{t("noVisits")}</p> : <div className="stack">
      {choices.map(([name]) => Object.keys(data[name]).length > 0 && <div key={name}><h3>{t(name)}</h3><ul>{Object.entries(data[name] as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([code, n]) => <li key={code}>{t(code)}: <strong>{n}</strong></li>)}</ul></div>)}
      {data.institution && Object.keys(data.institution).length > 0 && <div><h3>{t("institution")}</h3><ul>{Object.entries(data.institution as Record<string, number>).map(([code, n]) => <li key={code}>{code === "OTHER" ? (lang === "en" ? "Other" : "ಇತರೆ") : t(code)}: <strong>{n}</strong></li>)}</ul></div>}
      {([["disputeMonths", data.medianDisputeMonths], ["spentInr", data.medianSpentInr], ["spentDays", data.medianSpentDays], ["paidToReadRecordInr", data.medianPaidToReadInr]] as const).map(([name, value]) => value !== null && <p key={name}>{t(name)} ({t("median")}): <strong>{value}</strong></p>)}
      {data.medianOfficeVisits != null && <p>{lang === "en" ? "Median office visits" : "ಕಚೇರಿ ಭೇಟಿಗಳ ಮಧ್ಯಕ"}: <strong>{data.medianOfficeVisits}</strong></p>}
      {data.medianLostWagesInr != null && <p>{lang === "en" ? "Median lost wages (₹)" : "ಕಳೆದುಕೊಂಡ ಕೂಲಿಯ ಮಧ್ಯಕ (₹)"}: <strong>{data.medianLostWagesInr}</strong></p>}
      {([["bankAsks", data.bankAsks], ["bankRefusal", data.bankRefusals]] as const).map(([name, list]) => list.length > 0 && <div key={name}><h3>{t(name)}</h3><ul>{list.map((line: string, i: number) => <li key={i}>{line}</li>)}</ul></div>)}
    </div>}</Card></div>
  </div>;
}
