import { useContext, useEffect, useState } from "react";
import { org, rememberCase, request, session, type Approval, type CaseSummary, type Outreach, type Person, type Readiness, type Rules } from "./api";
import { Heirs, Icon } from "./art";
import type { Node } from "./family";
import { Land } from "./land";
import { AlertsTab, AssistTab, ChecksTab, DocumentsTab } from "./case-more";
import { ContactsTab, OutreachTab, StatementsTab } from "./case-people";
import { FamilyTab } from "./case-family";
import { AgentCard, MissingHeirCard } from "./agent";
import { DossiersTab, LandTab, MoneyTab, RecordsTab } from "./upgrade";
import { useOfflineCase } from "./offline-panel";
import { Badge, Button, Card, Check, day, Empty, Field, Form, go, Select, State, ToastContext, toneFor, useCases, useLoad, useSave, useText } from "./ui";

/** Everything the tabs share. `write` sends the version that was on screen, so a stale page cannot overwrite a newer one. */
export interface Case {
  id: string; base: string; summary?: CaseSummary; ready: Readiness; people: Person[]; rules?: Rules; outreach: Outreach[]; approvals: Approval[];
  tokens: Record<string, string>; busy: boolean; reload: () => void;
  offlineDrafts?: boolean;
  write: <T = unknown>(path: string, body?: unknown) => Promise<T | undefined>;
}

const is = (...roles: string[]) => roles.includes(session!.role);

/** A hypothetical ending for the hosted fictional case. It never changes readiness or submits a file. */
function DemoContinuation({ kase }: { kase: Case }) {
  const { t, explain } = useText();
  const [shown, setShown] = useState(false);
  const person = kase.people[0];
  const fictional = kase.summary?.locality === "ka-demo";
  const soleAdultChild = kase.people.length === 1 && person?.relation.kin === "CHILD" && !person.minor && person.isApplicant;
  if (!fictional || !soleAdultChild || kase.ready.state === "COMPLETE") return null;
  const assumed = new Set(["IDENTITY_NOT_PROVEN:" + person.displayToken, "ONLY_APPLICANTS_WORD"]);
  const stillOpen = kase.ready.reasons.filter(reason => !assumed.has(reason));
  return <Card title={t("demoContinuationTitle")} tone="warn">
    <p className="notice notice-warn"><strong>{t("demoOnly")}</strong> {t("demoContinuationIntro")}</p>
    <ol>
      <li>{t("demoIdentityAssumption")}</li>
      <li>{t("demoTreeAssumption")}</li>
    </ol>
    <p><a href="/demo/lira-family-tree-specimen.pdf" target="_blank" rel="noopener noreferrer">{t("demoSpecimen")}</a></p>
    <Button kind="quiet" onClick={() => setShown(!shown)}>{t(shown ? "hideDemoPreview" : "showDemoPreview")}</Button>
    {shown && <div className="stack" style={{ marginTop: "1rem" }}>
      <div className="row"><Badge tone={stillOpen.length ? "bad" : "ok"}>{t(stillOpen.length ? "demoStillBlocked" : "demoWouldBeComplete")}</Badge></div>
      {stillOpen.length > 0 && <ul>{stillOpen.map(reason => <li key={reason}>{explain(reason, kase.tokens)}</li>)}</ul>}
      <p className="muted">{t("demoNoChanges")}</p>
    </div>}
  </Card>;
}

/** Who proposed what, and that a second person is needed (V15). */
export function Pending({ approvals, tokens }: { approvals: Approval[]; tokens: Record<string, string> }) {
  const { t } = useText();
  const open = approvals.filter(row => row.state === "PENDING");
  if (!open.length) return null;
  return <Card title={t("pendingTitle")} tone="warn"><div className="stack">{open.map(row => <div key={row.kind + row.target}>
    <strong>{t(row.kind)}{tokens[row.target] ? " · " + tokens[row.target] : ""}</strong>{" "}<Badge tone="warn">{t("waitingSecond")}</Badge>
    <div className="muted">{t("proposedBy")}: {row.proposedBy} · {day(row.proposedAt)}{row.mine ? " · " + t("yours") : ""}</div>
  </div>)}</div></Card>;
}

const toneOf = (status?: string): Node["tone"] => { const tone = toneFor(status); return tone === "ok" || tone === "warn" || tone === "bad" ? tone : "plain"; };

/** The family around the land, with the person you press beside it. */
function Family({ kase }: { kase: Case }) {
  const { t } = useText();
  const { people, outreach } = kase;
  const [chosen, setChosen] = useState("");
  const person = people.find(row => row.id === chosen) ?? people[0];
  if (!person) return null;
  const queued = (id: string) => Boolean(outreach.find(row => row.personId === id)?.attempts?.some(item => item.channel.includes("CALL") && item.outcome === "QUEUED"));
  const status = (row: Person) => t(row.contactStatus ?? (row.protected ? "protected" : "NOT_STARTED"));
  const open = (tab: string) => () => go("/case/" + kase.id + "/" + tab);
  return <Card title={t("mapTitle")} actions={<span className="muted">{t("mapHint")}</span>}>
    <div className="stage3d">
      <Land className="night" center={t("landCentre")} selected={person.id} onSelect={setChosen} nodes={people.map(row => ({ id: row.id, token: row.displayToken, kin: row.relation.kin, ...(row.relation.via ? { via: row.relation.via } : {}),
        status: status(row), tone: toneOf(row.contactStatus), calling: !row.heardAt && queued(row.id) }))} />
      <div className="inspect" key={person.id} aria-live="polite">
        <span className="big">{person.displayToken}</span>
        <h3>{t(person.relation.kin)} · {t(person.sexReported)}</h3>
        <Badge tone={toneOf(person.contactStatus)}>{status(person)}</Badge>
        <span className="muted">{t(person.language ?? "UNKNOWN")} · {t(person.alive)}{person.isApplicant ? " · " + t("applicant") : ""}</span>
        <div className="row">
          <Button onClick={open("outreach")}><Icon name="phone" />{t("openOutreach")}</Button>
          <Button kind="quiet" onClick={open("contacts")}>{t("openContacts")}</Button>
          <Button kind="quiet" onClick={open("statements")}>{t("openStatements")}</Button>
        </div>
      </div>
    </div>
  </Card>;
}

function Overview({ kase }: { kase: Case }) {
  const { t, explain } = useText();
  const { ready, people, rules, summary, base, tokens } = kase;
  const [landOpen, setLandOpen] = useState(false);
  const [contacts, setContacts] = useState<{ key: string; ready: boolean }>({ key: "", ready: false });
  const contactIds = rules?.contactList.map(row => row.personId).filter(id => {
    const person = people.find(row => row.id === id);
    return !person || (!person.protected && !person.dnc && !person.heardAt);
  }).join(",") ?? "";
  const contactKey = JSON.stringify([base, contactIds, ready.version, rules?.contactList.length]);
  useEffect(() => {
    let active = true;
    setContacts({ key: contactKey, ready: Boolean(rules?.contactList.length && !contactIds) });
    if (contactIds) {
      void Promise.all(contactIds.split(",").map(id => request<{ items: { counts: boolean; blocked: boolean }[] }>(base + "/persons/" + encodeURIComponent(id) + "/contacts")))
        .then(results => { if (active) setContacts({ key: contactKey, ready: results.every(result => result.items.some(item => item.counts && !item.blocked)) }); })
        .catch(() => { if (active) setContacts({ key: contactKey, ready: false }); });
    }
    return () => { active = false; };
  }, [base, contactIds, contactKey, rules?.contactList.length]);
  const payments = useLoad<{ items: { id: string; amountPaise: string; state: string; waiverReason?: string }[] }>(is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER") ? base + "/payments" : null);
  const billing = useLoad<{ assignment?: { model: string; payerId: string; period: string; amountPaise: number; state: string; paymentUrl?: string; subscriptionActive?: boolean; simulated?: boolean } }>(is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER") ? base + "/institutional-billing" : null);
  const billingHistory = useLoad<{ items: { id: string; period: string; amountPaise: number; state: string; simulated: boolean; paymentUrl?: string }[] }>(is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER") ? base + "/institutional-billing/history" : null);
  const reached = people.filter(person => person.heardAt).length;
  const steps = [
    ["stepFamily", people.length > 0, "family"], ["stepRules", Boolean(rules), "family"], ["stepContacts", contacts.key === contactKey && contacts.ready, "contacts"],
    ["stepOutreach", reached > 0, "outreach"], ["stepSubmit", ["SUBMITTED_TO_VA", "WATCHING"].includes(summary?.stage ?? ""), "submit"],
  ] as const;
  const next = steps.find(([, done]) => !done);
  return <div className="stack">
    <Card title={t("journey")}><ol className="steps">{steps.map(([label, done, tab]) => <li key={label} className={done ? "done" : next?.[0] === label ? "now" : ""}><a href={"#/case/" + kase.id + "/" + tab}>{t(label)}</a></li>)}</ol>
      {next && <div className="row" style={{ marginTop: "1rem" }}><span>{t("nextStep")}: <strong>{t(next[0])}</strong></span><Button onClick={() => go("/case/" + kase.id + "/" + next[2])}>{t("next")} →</Button></div>}
    </Card>
    <DemoContinuation kase={kase} />
    <AgentCard kase={kase} />
    <MissingHeirCard kase={kase} />
    <Pending approvals={kase.approvals} tokens={tokens} />
    {people.length > 0 && <div className="landscape-access"><button type="button" className="btn btn-quiet" onClick={() => setLandOpen(value => !value)} aria-expanded={landOpen}>{t(landOpen ? "hideLandscape" : "viewLandscape")}</button></div>}
    {landOpen && <Family kase={kase} />}
    <div className="grid">
      <Card title={t("readiness")} tone={ready.state === "COMPLETE" ? "ok" : "bad"}>
        <p><strong>{t(ready.state)}</strong> — {t(ready.state === "COMPLETE" ? "completeNote" : "incompleteNote")}</p>
        <ul>{ready.reasons.map(reason => <li key={reason}>{explain(reason, tokens)}</li>)}</ul>
      </Card>
      <div className="stack">
        {people.length > 0 && <Card title={t("heard")}><p><strong>{reached} / {people.length}</strong></p>
          <div className="bar" role="progressbar" aria-valuenow={reached} aria-valuemin={0} aria-valuemax={people.length}><i style={{ width: (reached / people.length) * 100 + "%" }} /></div></Card>}
        {billing.data && <Card title={t("institutionalBilling")}><p>{t("institutionalRates")}</p>
          {billing.data.assignment && <><p>{t(billing.data.assignment.model)} · {billing.data.assignment.payerId} · {billing.data.assignment.period} · ₹{billing.data.assignment.amountPaise / 100} · {t(billing.data.assignment.state)}</p>
            {billing.data.assignment.simulated && <p>{t("simulatedPayment")}</p>}
            {billing.data.assignment.paymentUrl && <a href={billing.data.assignment.paymentUrl} target="_blank" rel="noreferrer">{t("institutionalPaymentLink")}</a>}
            {is("CENTRAL_REVIEWER") && billing.data.assignment.state === "UNPAID" && <Button onClick={() => { void kase.write("/institutional-billing/collect", {}).then(() => { billing.reload(); billingHistory.reload(); }); }}>{t("createInstitutionalLink")}</Button>}
            {is("CENTRAL_REVIEWER") && billing.data.assignment.model === "BRANCH" && <Button kind="quiet" onClick={() => { void kase.write("/institutional-billing/subscription", { active: !billing.data?.assignment?.subscriptionActive }).then(() => billing.reload()); }}>{t(billing.data.assignment.subscriptionActive ? "stopSubscription" : "resumeSubscription")}</Button>}
            {is("CENTRAL_REVIEWER") && ["UNKNOWN", "SENDING"].includes(billing.data.assignment.state) && <Form busy={kase.busy} submit="reconcileInvoice" onSubmit={async values => {
              const made = await kase.write("/institutional-billing/reconcile", { result: values.result, reference: values.reference });
              billing.reload(); billingHistory.reload();
              return made;
            }}><p>{t("reconcileInvoiceHelp")}</p><Field label="providerOutcome"><Select name="result" options={["PAID", "NOT_CREATED"]} required /></Field>
              <Field label="providerReference"><input name="reference" required maxLength={120} /></Field></Form>}
          </>}
          {is("OPERATOR") && !billing.data.assignment && <Form busy={kase.busy} submit="recordInstitutionalInvoice" onSubmit={async values => {
            const made = await kase.write("/institutional-billing", { model: values.model, payerId: values.payerId });
            billing.reload(); billingHistory.reload();
            return made;
          }}><Field label="fundingModel"><Select name="model" options={["PROGRAMME", "BRANCH"]} required /></Field>
            <Field label="payerIdentifier"><input name="payerId" required pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,95}" /></Field></Form>}
          {billingHistory.data && billingHistory.data.items.length > 0 && <details><summary>{t("invoiceHistory")}</summary>
            {billingHistory.data.items.map(row => <div key={row.id}><p>{row.period} · ₹{row.amountPaise / 100} · {t(row.state)} {row.simulated && "· " + t("simulatedPayment")}</p>
              {row.paymentUrl && <a href={row.paymentUrl} target="_blank" rel="noreferrer">{t("institutionalPaymentLink")}</a>}
              {is("CENTRAL_REVIEWER") && row.state === "UNPAID" && <Button onClick={() => { void kase.write("/institutional-billing/collect", { invoiceId: row.id }).then(() => { billing.reload(); billingHistory.reload(); }); }}>{t("createInstitutionalLink")}</Button>}
              {is("CENTRAL_REVIEWER") && ["UNKNOWN", "SENDING"].includes(row.state) && <Form busy={kase.busy} submit="reconcileInvoice" onSubmit={async values => {
                const made = await kase.write("/institutional-billing/reconcile", { invoiceId: row.id, result: values.result, reference: values.reference }); billing.reload(); billingHistory.reload(); return made;
              }}><p>{t("reconcileInvoiceHelp")}</p><Field label="providerOutcome"><Select name="result" options={["PAID", "NOT_CREATED"]} required /></Field>
                <Field label="providerReference"><input name="reference" required maxLength={120} /></Field></Form>}
            </div>)}</details>}
        </Card>}
        {payments.data && payments.data.items.length > 0 && <Card title={t("fee")}><p className="muted">{t("historicalPayments")}</p>
          {payments.data.items.map(row => <p key={row.id}><strong>₹{Number(row.amountPaise) / 100}</strong> <Badge tone="ok">{t(row.state)}{row.waiverReason ? " – " + t(row.waiverReason) : ""}</Badge></p>)}
        </Card>}
      </div>
    </div>
  </div>;
}

function Submit({ kase }: { kase: Case }) {
  const { t, explain } = useText();
  const { ready, tokens, base, approvals, people, write, busy } = kase;
  const [note, setNote] = useState("");
  const pending = approvals.find(row => row.kind === "SUBMIT_TO_VA" && row.state === "PENDING");
  const frozen = ready.reasons.includes("FROZEN");
  const referrable = people.map(person => person.id);
  const [refer, setRefer] = useState("");
  const [kind, setKind] = useState("LEGAL_AID");
  const mediationBlocked = people.some(person => person.minor || !person.heardAt);
  return <div className="stack">
    <Pending approvals={approvals} tokens={tokens} />
    <DemoContinuation kase={kase} />
    <Card title={t("submitTitle")}>
      <p className="muted">{t("twoPeople")}</p>
      <p><Badge tone={ready.state === "COMPLETE" ? "ok" : "bad"}>{t(ready.state)}</Badge></p>
      <details><summary>{t("reasons")} ({ready.reasons.length})</summary><ul>{ready.reasons.map(reason => <li key={reason}>{explain(reason, tokens)}</li>)}</ul></details>
      <div className="row">
        {is("OPERATOR") && !pending && <Button disabled={busy || frozen} onClick={() => void write("/submit-to-va")}>{t("proposeSubmit")}</Button>}
        {is("OPERATOR") && pending && <Button kind="quiet" disabled={busy} onClick={() => void write("/submit-to-va")}>{t("proposeSubmit")}</Button>}
        {is("REVIEWER") && pending && !pending.mine && <Button disabled={busy || frozen} onClick={() => void write("/submit-to-va")}>{t("confirmSubmit")}</Button>}
        {!is("ADMIN", "DLSA_PARTNER") && <Button kind="quiet" onClick={async () => {
          try {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(await request<Blob>(base + "/va-packet/pdf"));
            link.download = "lira-va-file.pdf";
            link.click();
            URL.revokeObjectURL(link.href);
          } catch (error) { setNote(t((error as Error).message)); }
        }}>↓ {t("vaPdf")}</Button>}
        {is("CENTRAL_REVIEWER") && <Button kind="quiet" onClick={async () => {
          try {
            const pack = await request<{ items: unknown[]; footer: string }>(base + "/evidence-pack");
            setNote(pack.items.length + " " + t("inLog"));
          } catch (error) { setNote(t((error as Error).message)); }
        }}>{t("evidence")}</Button>}
      </div>
      {note && <p className="notice" role="status">{note}</p>}
    </Card>
    <div className="grid">
      {is("REVIEWER", "SAFETY_LEAD") && <Card title={frozen ? t("unfreeze") : t("freeze")}>
        {frozen ? <Button disabled={busy} onClick={() => void write("/unfreeze")}>{t("unfreeze")}</Button>
          : <Form busy={busy} submit="freeze" onSubmit={values => write("/freeze", { reasonCode: values.reasonCode })}>
            <Field label="reason"><Select name="reasonCode" options={["HEIR_OBJECTION", "COERCION_CONCERN", "FRAUD_CONCERN"]} /></Field></Form>}
      </Card>}
      {is("OPERATOR", "CENTRAL_REVIEWER") && referrable.length > 0 && <Card title={t("referrals")}>
        {mediationBlocked && <p className="notice notice-warn">{t("mediationBlocked")}</p>}
        <Form busy={busy} submit="refer" onSubmit={values => write("/referrals", { personId: refer || referrable[0], to: values.to, kind })}>
          <Field label="person"><Select options={referrable} value={refer || referrable[0]} onChange={setRefer} label={id => tokens[id] ?? id} /></Field>
          <Field label="referTo"><Select name="to" options={["DLSA", "TAHSILDAR", "RI", "ADVOCATE_PANEL", "ONE_STOP_CENTRE"]} /></Field>
          <Field label="referKind"><Select value={kind} onChange={setKind} options={["LEGAL_AID", "OBJECTION_HELP", "PERSONAL_LAW_REVIEW", ...(mediationBlocked ? [] : ["MEDIATION"])]} /></Field>
        </Form>
      </Card>}
    </div>
  </div>;
}

/** The same screens, in the order the work happens. */
const stages: [string, string[]][] = [["", ["overview"]], ["grpFamily", ["family", "contacts", "outreach", "statements", "alerts"]], ["grpLand", ["documents", "land", "records", "checks"]],
  ["grpFinish", ["submit", "dossiers", "money"]], ["grpHelp", ["assist"]]];

export function CasePage({ id, tab }: { id: string; tab: string }) {
  const { t } = useText();
  const toast = useContext(ToastContext);
  const base = org() + "/cases/" + encodeURIComponent(id);
  const ready = useLoad<Readiness>(base + "/readiness");
  const list = useCases(!is("ADMIN", "DLSA_PARTNER"));
  const people = useLoad<{ items: Person[] }>(base + "/persons");
  const rules = useLoad<Rules>(people.data?.items.length ? base + "/rules" : null);
  const outreach = useLoad<{ items: Outreach[] }>(base + "/outreach");
  const approvals = useLoad<{ items: Approval[] }>(base + "/approvals");
  const reload = () => { ready.reload(); list.reload(); people.reload(); rules.reload(); outreach.reload(); approvals.reload(); };
  const { save, busy } = useSave(reload);
  const offline = useOfflineCase(id, base, reload);
  useEffect(() => { if (ready.data) rememberCase(id, ready.data.version); }, [id, ready.data]);
  if (!ready.data || !people.data) return <>{offline.panel}<State loading={ready.loading || people.loading} error={ready.error ?? people.error} /></>;

  const summary = list.data?.find(row => row.id === id);
  const persons = people.data.items;
  const kase: Case = {
    id, base, summary, ready: ready.data, people: persons, rules: rules.data, outreach: outreach.data?.items ?? [], approvals: approvals.data?.items ?? [],
    tokens: Object.fromEntries(persons.map(person => [person.id, person.displayToken])), busy: busy || offline.busy, reload,
    offlineDrafts: offline.offlineEnabled,
    write: <T,>(path: string, body: unknown = {}) => offline.offlineEnabled && (path === "/documents" || path === "/land-profile")
      ? offline.queue(path, body as Record<string, unknown>, ready.data!.version) as Promise<T | undefined>
      : save<T>(base + path, body, ready.data!.version),
  };
  const tabs = ["overview", "family", "documents", "contacts", "outreach", "statements", "submit", "alerts",
    ...(summary && summary.goal !== "inherit" ? ["checks"] : []), "land", "records", "money", "dossiers", "assist"].filter(name => !["documents", "records"].includes(name) || is("OPERATOR", "REVIEWER"));
  const current = tabs.includes(tab) ? tab : "overview";
  const frozen = ready.data.reasons.includes("FROZEN");
  const heard = persons.filter(person => person.heardAt).length;
  return <div>
    <header className="casehead">
      <div>
        <div className="crumbs"><a href="#/cases">{t("navCases")}</a><span>/</span><span>{id.slice(0, 8)}</span>
          <button type="button" className="btn btn-quiet" onClick={() => void navigator.clipboard?.writeText(id).then(() => toast({ tone: "ok", message: t("copied") }))}>{t("copy")}</button></div>
        <h1>{t("file_" + (summary?.goal ?? "inherit"))}</h1>
      </div>
      <div className="stats">
        <div><small>{t("readiness")}</small><Badge tone={ready.data.state === "COMPLETE" ? "ok" : "bad"}>{t(ready.data.state)}</Badge></div>
        <div><small>{t("stage")}</small>{summary ? <Badge tone={summary.stage === "FROZEN" ? "bad" : "info"}>{t(summary.stage)}</Badge> : "—"}</div>
        <div><small>{t("heard")}</small>{persons.length ? <Heirs people={persons} /> : <span className="muted">{t("startWithFamily")}</span>}</div>
        <div><small>{t("village")} · {t("version")} {ready.data.version}</small><span>{t("pilotVillage")}</span></div>
      </div>
    </header>
    {frozen && <p className="notice notice-bad" role="alert">{t("frozenBanner")}</p>}
    {offline.panel}
    <nav className="flowbar">{stages.map(([group, names]) => { const here = names.filter(name => tabs.includes(name)); return here.length > 0 && <div key={group} className="flowstep">
      {group && <small>{t(group)}</small>}<div className="pills rainbow">{here.map(name => <a key={name} href={"#/case/" + id + "/" + name} aria-current={current === name ? "page" : undefined}>
        <Icon name={name} />{t("tab" + name[0]!.toUpperCase() + name.slice(1))}</a>)}</div></div>; })}</nav>
    {current === "overview" ? <Overview kase={kase} /> : current === "family" ? <FamilyTab kase={kase} /> : current === "documents" ? <DocumentsTab kase={kase} />
      : current === "contacts" ? <ContactsTab kase={kase} /> : current === "outreach" ? <OutreachTab kase={kase} /> : current === "statements" ? <StatementsTab kase={kase} />
      : current === "submit" ? <Submit kase={kase} /> : current === "alerts" ? <AlertsTab kase={kase} /> : current === "checks" ? <ChecksTab kase={kase} />
      : current === "assist" ? <AssistTab kase={kase} /> : current === "land" ? <LandTab kase={kase} /> : current === "records" ? <RecordsTab kase={kase} />
      : current === "money" ? <MoneyTab kase={kase} /> : current === "dossiers" ? <DossiersTab kase={kase} /> : <Empty />}
  </div>;
}
