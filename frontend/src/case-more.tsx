import { useState } from "react";
import { AgentAnswer, MoreAgents } from "./upgrade";
import { session, type Mutation } from "./api";
import type { Case } from "./case";
import { Badge, Button, Card, Check, day, Empty, Field, Form, Select, State, toneFor, useLoad, useText } from "./ui";

const is = (...roles: string[]) => roles.includes(session!.role);
const yesNo = ["UNKNOWN", "NO", "YES"] as const;

export function DocumentsTab({ kase }: { kase: Case }) {
  const { t, lang } = useText();
  const sources = useLoad<{ items: { source: { id: string; kind: string; issuer: string; reference: string; dateText: string; assurance: string }; freshness: string; reviewedFields: { fieldCode: string; state: string }[] }[] }>(kase.base + "/sources");
  const findings = useLoad<{ items: { findingId: string; fieldCode: string; reason: string; sources: { original: string }[] }[] }>(kase.base + "/findings");
  const checklist = useLoad<{ guidance: { actions: { code: string; deskLabel: string; question: string; reasonText: string }[] } }>(kase.base + "/checklist?locale=" + lang);
  const reload = () => { sources.reload(); findings.reload(); checklist.reload(); };
  const attach = async (path: string, body: unknown) => { const result = await kase.write(path, body); reload(); return result; };
  return <div className="stack">
    <Card title={t("documents")}>
      <State loading={sources.loading} error={sources.error} />
      {sources.data && !sources.data.items.length && <Empty />}
      {sources.data && sources.data.items.length > 0 && <div className="table"><table><thead><tr>{["kind", "issuer", "reference", "dateText", "freshness"].map(head => <th key={head}>{t(head)}</th>)}</tr></thead>
        <tbody>{sources.data.items.map(({ source, freshness, reviewedFields }) => <tr key={source.id}>
          <td><strong>{t(source.kind)}</strong>{source.kind === "RELATIONSHIP" && <div><Badge tone="warn">{t("REPORTED_CLAIM")}</Badge></div>}
            {reviewedFields.length > 0 && <div className="muted">{t("reviewedFields")}: {reviewedFields.map(field => field.fieldCode).join(", ")}</div>}</td>
          <td>{source.issuer}</td><td>{source.reference}</td><td>{source.dateText}</td><td><Badge tone={freshness === "CURRENT" ? "ok" : "warn"}>{t(freshness)}</Badge></td></tr>)}</tbody></table></div>}
    </Card>
    <div className="grid">
      <Card title={t("findings")}>
        {findings.data?.items.length ? findings.data.items.map(finding => <div key={finding.findingId} className="notice notice-bad" style={{ marginBottom: ".5rem" }}>
          <strong>{finding.fieldCode}</strong> · {finding.reason}<div className="row">{finding.sources.map((row, index) => <code key={index}>{row.original}</code>)}</div></div>) : <Empty />}
      </Card>
      <Card title={t("checklist")}>
        {/* The same question can be raised for several records: show it once, with how many. */}
        {checklist.data?.guidance.actions.length ? <ul>{Object.values(checklist.data.guidance.actions.reduce<Record<string, NonNullable<typeof checklist.data>["guidance"]["actions"]>>((all, action) => { (all[action.question + "|" + action.deskLabel + "|" + action.reasonText] ??= []).push(action); return all; }, {})).map(same => <li key={same[0]!.code}>
          <strong>{same[0]!.question}</strong>{same.length > 1 && <span className="badge badge-info"> × {same.length}</span>}
          <div className="muted">{same[0]!.deskLabel} · {same[0]!.reasonText}</div></li>)}</ul> : <Empty />}
      </Card>
    </div>
    {is("OPERATOR") && <div className="grid">
      <Card title={t("addSource")}><p className="muted">{t("uploadNote")}</p>
        <Form busy={kase.busy} submit="add" onSubmit={values => attach("/sources/manual", { ...values, pages: Number(values.pages), attested: true, version: "1" })}>
          <Field label="kind"><Select name="kind" options={["RTC", "MUTATION", "RELATIONSHIP", "DEED", "ENCUMBRANCE", "SKETCH", "NOTICE", "OFFICIAL_STATUS"]} /></Field>
          <Field label="issuer"><input name="issuer" required maxLength={120} /></Field><Field label="reference"><input name="reference" required maxLength={100} /></Field>
          <Field label="issuedOn"><input type="date" name="issuedOn" required /></Field><Field label="dateText"><input name="dateText" required maxLength={120} /></Field>
          <Field label="pages"><input type="number" name="pages" min={1} max={15} defaultValue={1} required /></Field>
          <Check name="attested" label="attested" required />
        </Form>
      </Card>
      <Card title={t("attachFixture")}>
        <Form busy={kase.busy} submit="add" onSubmit={values => attach("/sources/fixture", { fixtureId: values.fixtureId })}>
          <Field label="reference"><select name="fixtureId">{["rtc-deceased-holder-v1", "rtc-clean-v1", "mutation-clean-v1", "mutation-conflict-v1", "relationship-v1", "notice-v1", "official-status-v1", "deed-v1", "encumbrance-v1", "sketch-v1", "stale-rtc-v1"].map(id => <option key={id}>{id}</option>)}</select></Field>
        </Form>
      </Card>
    </div>}
  </div>;
}

export function AlertsTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const outbox = useLoad<{ items: { id: string; personId: string; channel: string; state: string; officialDateText?: string; createdAt: string }[] }>(kase.base + "/alert-outbox");
  const [kind, setKind] = useState("OFFICIAL_NOTICE_DATE");
  const send = async (path: string, body: unknown = {}) => { const result = await kase.write(path, body); outbox.reload(); return result; };
  return <div className="stack">
    <Card title={t("parcelAlerts")} actions={is("OPERATOR") && <Button disabled={kase.busy || !kase.rules} onClick={() => void send("/watches")}>{t("watchAll")}</Button>}>
      {is("REVIEWER") ? <Form busy={kase.busy} submit="send" onSubmit={values => send("/official-alerts", { kind, officialDateText: values.date,
        ...(values.tokens ? { outcomeTokens: values.tokens.toUpperCase().split(/[\s,]+/).filter(Boolean) } : {}), ...(values.name ? { noticeName: values.name } : {}) })}>
        <Field label="officialKind"><Select options={["OFFICIAL_NOTICE_DATE", "BHOOMI_OUTCOME", "CHARGE_DETECTED"]} value={kind} onChange={setKind} /></Field>
        <Field label="officialDate"><input name="date" required maxLength={40} /></Field>
        {kind === "BHOOMI_OUTCOME" && <Field label="outcomeTokens"><input name="tokens" /></Field>}
        {kind === "OFFICIAL_NOTICE_DATE" && <Field label="deceasedName"><input name="name" maxLength={120} /></Field>}
      </Form> : <p className="muted">{t("reviewerRecords")}</p>}
    </Card>
    <Card title={t("alertHistory")} actions={<Button onClick={() => outbox.reload()}>{t("refresh")}</Button>}>
      <State loading={outbox.loading} error={outbox.error} />
      {outbox.data && !outbox.data.items.length && <Empty />}
      <ol className="timeline">{outbox.data?.items.map(row => <li key={row.id}><strong>{kase.tokens[row.personId] ?? "—"}</strong> · {t(row.channel)} · <Badge tone="info">{t(row.state)}</Badge>
        <div className="muted">{row.officialDateText} · {day(row.createdAt)}</div></li>)}</ol>
    </Card>
  </div>;
}

interface Range { status: string; reason?: string; minPaise?: string; maxPaise?: string; count?: number; confidence?: string; sampledFrom?: string; sampledTo?: string; likelyBelowMarket?: boolean; guidanceValuePaise?: string }
const rupees = (paise: string) => "₹" + (Number(paise) / 100).toLocaleString("en-IN");

export function ChecksTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const borrow = kase.summary?.goal === "borrow";
  const step = useLoad<{ step: string }>(borrow ? kase.base + "/borrow/first-step" : null);
  const checks = useLoad<{ label: string; items: { code: string; state: string }[] }>(borrow ? null : kase.base + "/sell-checks");
  const [rangeId, setRangeId] = useState("");
  const range = useLoad<Range>(rangeId ? kase.base + "/price-ranges/" + rangeId : null);
  return <div className="grid">
    {step.data && <Card title={t("firstStep")} tone={step.data.step === "LAND_PACKET" ? undefined : "warn"}><p><strong>{t(step.data.step)}</strong></p></Card>}
    {!borrow && <Card title={t("sellChecks")}>
      {checks.data && <><p><Badge tone={checks.data.label === "NO_RED_FLAG_FOUND" ? "ok" : "bad"}>{t(checks.data.label)}</Badge></p>
        <ul>{checks.data.items.map(item => <li key={item.code}>{t(item.code)} <Badge tone={toneFor(item.state)}>{t(item.state)}</Badge></li>)}</ul></>}
      {is("REVIEWER") && <Form busy={kase.busy} submit="runChecks" onSubmit={async values => { const result = await kase.write("/sell-checks", values); checks.reload(); return result; }}>
        <Field label="landType"><Select name="landType" options={["UNKNOWN", "PRIVATE", "GRANT", "PTCL", "TRUST", "GOVERNMENT", "INSTITUTIONAL"]} /></Field>
        {["ceilingExcess", "s80Restricted", "preferentialRight", "minorHasShare", "rccmsCasePending"].map(name => <Field key={name} label={name}><Select name={name} options={yesNo} /></Field>)}
      </Form>}
    </Card>}
    <Card title={t("priceTitle")}>
      {is("OPERATOR") && <Button disabled={kase.busy} onClick={async () => { const made = await kase.write<Mutation>("/price-range/evaluate"); if (made) setRangeId(made.id); }}>{t("evaluate")}</Button>}
      {range.data?.status === "ABSTAINED" && <p className="notice notice-warn"><strong>{t(range.data.reason!).startsWith(t("abstained")) ? t(range.data.reason!) : t("abstained") + " – " + t(range.data.reason!)}</strong></p>}
      {range.data?.status === "RANGE" && <>
        <p><span className="muted">{t("lower")}</span> <strong>{rupees(range.data.minPaise!)}</strong> · <span className="muted">{t("upper")}</span> <strong>{rupees(range.data.maxPaise!)}</strong></p>
        <p className="muted">{t("salesCount")}: {range.data.count} · {t("confidence")}: {t(range.data.confidence!)} · {range.data.sampledFrom} – {range.data.sampledTo}</p>
        {range.data.guidanceValuePaise && <p>{t("guidance")}: {rupees(range.data.guidanceValuePaise)}</p>}
        {range.data.likelyBelowMarket && <Badge tone="warn">{t("belowMarket")}</Badge>}
      </>}
    </Card>
  </div>;
}

/** The agent's answer in words. It is schema-checked by the API; codes are translated here. */
function Suggestion({ output, tokens }: { output: unknown; tokens: Record<string, string> }) {
  const { t, lang } = useText();
  const data = (output ?? {}) as { findings?: { code: string; persons: string[]; explanation: string }[]; summaryEn?: string; summaryKn?: string; nextActions?: { code: string; persons: string[] }[] };
  const who = (list: string[]) => list.map(token => tokens[token] ?? token).join(", ");
  if (!output) return <p className="muted">{t("INVALID")}</p>;
  return <div className="stack">
    {data.summaryEn && <p>{lang === "en" ? data.summaryEn : data.summaryKn}</p>}
    {data.findings?.map((finding, index) => <div key={index} className="finding"><div className="row"><strong>{t(finding.code)}</strong>{finding.persons.length > 0 && <Badge tone="warn">{who(finding.persons)}</Badge>}</div><p>{finding.explanation}</p></div>)}
    {data.findings && !data.findings.length && <p>{t("noGaps")}</p>}
    {data.nextActions && data.nextActions.length > 0 && <ol>{[...data.nextActions.reduce((lines, action) => { const line = t(action.code) + " " + who(action.persons); return lines.set(line, (lines.get(line) ?? 0) + 1); }, new Map<string, number>())].map(([line, times]) => <li key={line}>{line}{times > 1 ? " × " + times : ""}</li>)}</ol>}
  </div>;
}

/** Records and flags come first on the other tabs; suggestions never change anything on their own (G03, T78). */
export function AssistTab({ kase }: { kase: Case }) {
  const { t, explain } = useText();
  const list = useLoad<{ items: { id: string; agentKey: string; status: string; output: unknown; createdAt: string }[] }>(kase.base + "/ai-suggestions");
  const send = async (path: string, body: unknown) => { const result = await kase.write(path, body); list.reload(); return result; };
  const flags = kase.rules?.flags.filter(flag => !flag.closed) ?? [];
  return <div className="stack">
    <p className="notice">{t("suggestionsNote")}</p>
    <Card title={t("flags")}>{flags.length ? <ul>{flags.map(flag => <li key={flag.id}>{explain(flag.kind)} {flag.persons.map(id => kase.tokens[id] ?? id).join(", ")}</li>)}</ul> : <Empty />}</Card>
    {is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER") && <div className="row">
      {is("REVIEWER", "CENTRAL_REVIEWER") && <Button disabled={kase.busy} onClick={() => void send("/ai-suggestions", { agent: "objector" })}>{t("askObjector")}</Button>}
      <Button kind="quiet" disabled={kase.busy} onClick={() => void send("/ai-suggestions", { agent: "staff_explainer" })}>{t("askExplainer")}</Button>
    </div>}
    <MoreAgents kase={kase} reload={list.reload} />
    <State loading={list.loading} error={list.error} />
    {list.data?.items.map(row => <Card key={row.id} title={t("agent_" + row.agentKey)} tone={row.status === "SUGGESTED" ? "warn" : undefined} actions={<Badge tone={row.status === "ACCEPTED" ? "ok" : "warn"}>{t(row.status)}</Badge>}>
      {["objector", "staff_explainer"].includes(row.agentKey) || !row.output ? <Suggestion output={row.output} tokens={kase.tokens} /> : <AgentAnswer value={row.output} />}
      {row.status === "SUGGESTED" && is("REVIEWER", "CENTRAL_REVIEWER") && <div className="row">
        <Button disabled={kase.busy} onClick={() => void send("/ai-suggestions/" + row.id + "/decision", { accept: true })}>{t("accept")}</Button>
        <Button kind="danger" disabled={kase.busy} onClick={() => void send("/ai-suggestions/" + row.id + "/decision", { accept: false })}>{t("reject")}</Button>
      </div>}
    </Card>)}
  </div>;
}
