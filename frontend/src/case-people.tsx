import { useContext, useEffect, useRef, useState } from "react";
import { TryCall } from "./trycall";
import { Icon } from "./art";
import { org, request, session, type Person, type Statement } from "./api";
import type { Case } from "./case";
import { Badge, Button, Card, Check, day, Empty, Field, Form, Select, State, ToastContext, toneFor, useLoad, useSave, useText } from "./ui";

const is = (...roles: string[]) => roles.includes(session!.role);

function HeirCard({ kase, person }: { kase: Case; person: Person }) {
  const { t } = useText();
  const path = "/persons/" + person.id;
  const contacts = useLoad<{ items: { id: string; masked: string; sources: string[]; counts: boolean; blocked: boolean; blockReason?: string }[] }>(kase.base + path + "/contacts");
  const { save } = useSave();
  const [tier, setTier] = useState("TIER_B_IN_PERSON");
  const [kind, setKind] = useState("ACCESS");
  const hidden = person.protected && !is("CENTRAL_REVIEWER", "SAFETY_LEAD");
  const decides = is("OPERATOR", "CENTRAL_REVIEWER");
  const pending = (type: string) => kase.approvals.find(row => row.kind === type && row.target === person.id && row.state === "PENDING");
  /** The proposer never sees the confirm button (T77). */
  const mayAct = (type: string) => is("OPERATOR") ? !pending(type) : Boolean(pending(type) && !pending(type)!.mine);
  const send = async (action: string, body: unknown = {}) => { const result = await kase.write(path + "/" + action, body); contacts.reload(); return result; };
  return <article className="person">
    <div className="row between">
      <div className="row"><span className="avatar">{person.displayToken}</span><div><strong>{t(person.relation.kin)}</strong> · {t(person.sexReported)}<div className="muted">{t(person.alive)}</div></div></div>
      <div className="row">{person.isApplicant && <Badge tone="info">{t("applicant")}</Badge>}{person.protected && <Badge tone="bad">{t("protected")}</Badge>}</div>
    </div>
    {hidden ? <p className="notice notice-warn">{t("protectedText")}</p> : <>
      <div>{t("status")}: <Badge tone={toneFor(person.contactStatus)}>{t(person.contactStatus ?? "UNKNOWN")}</Badge></div>
      <div className="muted">{t("identity")}: {t(person.identityTier ?? "NONE")}<br />{t("channelPlan")}: {t(person.channelPlan ?? "UNKNOWN")} · {t(person.language ?? "UNKNOWN")}</div>
      <details><summary>{t("contacts")} ({contacts.data?.items.length ?? 0})</summary>
        {contacts.data?.items.map(point => <p key={point.id} className="row"><code>{point.masked || "••••"}</code>
          <Badge tone={point.blocked ? "bad" : point.counts ? "ok" : "warn"}>{point.blocked ? t("blocked") + (point.blockReason ? ": " + t("CONTACT_BLOCKED_" + point.blockReason) : "") : t(point.counts ? "counts" : "singleSource")}</Badge>
          <span className="muted">{point.sources.map(t).join(", ")}</span></p>)}
        {is("OPERATOR", "CENTRAL_REVIEWER") && !person.dnc && <>
          <Form busy={kase.busy} submit="addNumber" onSubmit={values => send("contacts", { kind: "MOBILE", ...values })}>
            <Field label="number" wide><input name="value" type="tel" inputMode="numeric" autoComplete="off" required minLength={6} maxLength={20} /></Field>
            <Field label="source"><Select name="source" options={["HEIR_SELF", "HEIR_OWN_DOC", "NON_APPLICANT_HEIR", "APPLICANT", "OPERATOR_ENTRY"]} blank required /></Field>
            <Field label="sourcePerson"><Select name="byToken" options={kase.people.map(row => row.displayToken)} blank label={value => value} /></Field>
          </Form>
          <p className="muted">{t("maskedNote")} {t("numberHint")}</p>
        </>}
      </details>
      <details><summary>{t("moreOptions")} · {person.displayToken}</summary><div className="stack">
        {decides && !person.heardAt && person.contactStatus !== "NOT_REACHED_NOT_INFORMED" && mayAct("NOT_REACHED") &&
          <Button kind="quiet" disabled={kase.busy} onClick={() => void send("not-reached")}>{t(is("OPERATOR") ? "proposeNotReached" : "confirmNotReached")}</Button>}
        {decides && mayAct("ACCEPT_IDENTITY") && <div className="stack">
          <p className="muted">{t("identityEvidenceWarning")}</p>
          <div className="row"><Select value={tier} onChange={setTier} options={["TIER_B_IN_PERSON", "TIER_B_REFEREE", "TIER_A_HANDSET", "TIER_A_SHARED_PHONE"]} />
            <Button kind="quiet" disabled={kase.busy} onClick={() => void send("identity", { tier })}>{t(is("OPERATOR") ? "proposeIdentity" : "confirmIdentity")}</Button></div></div>}
        {decides && !person.dnc && <Button kind="danger" disabled={kase.busy} onClick={() => { if (confirm(t("optOutConfirm"))) void send("opt-out"); }}>{t("optOut")}</Button>}
        {decides && person.alive !== "DEATH_VERIFIED" && <details><summary>{t("recordDeath")}</summary><p className="muted">{t("deathRule")}</p>
          <Form busy={kase.busy} submit="save" onSubmit={values => send("death-claim", Object.fromEntries(["certificateVerified", "triedOwnNumber", "triedSpouse", "triedChildren"].map(name => [name, values[name] === "on"])))}>
            {["certificateVerified", "triedOwnNumber", "triedSpouse", "triedChildren"].map(name => <Check key={name} name={name} label={name} />)}
          </Form></details>}
        {is("CENTRAL_REVIEWER", "SAFETY_LEAD") && !person.protected && <Button kind="danger" disabled={kase.busy} onClick={() => void send("protect")}>{t("protect")}</Button>}
        {is("CENTRAL_REVIEWER", "SAFETY_LEAD") && <div className="row">
          <Select value={kind} onChange={setKind} options={["ACCESS", "CORRECTION", "ERASURE"]} />
          <Button kind="quiet" onClick={async () => {
            const made = await save<{ id: string }>(org() + "/dsr", { kind, caseId: kase.id, personId: person.id });
            if (made) localStorage.setItem("dsr", JSON.stringify([made.id, ...JSON.parse(localStorage.getItem("dsr") ?? "[]") as string[]].slice(0, 10)));
          }}>{t("dataRequest")}</Button></div>}
      </div></details>
    </>}
  </article>;
}

export function ContactsTab({ kase }: { kase: Case }) {
  if (!kase.people.length) return <Empty />;
  return <div className="grid">{kase.people.map(person => <HeirCard key={person.id} kase={kase} person={person} />)}</div>;
}

const base32 = "0123456789bcdefghjkmnpqrstuvwxyz";
/** Standard geohash: the visit record keeps a coarse location code, never raw coordinates. */
function geohash(lat: number, lon: number, length = 7) {
  const range = [[-180, 180], [-90, 90]] as [number, number][];
  let hash = "", bits = 0, value = 0, even = true;
  while (hash.length < length) {
    const span = range[even ? 0 : 1]!, at = even ? lon : lat, mid = (span[0] + span[1]) / 2;
    value = value * 2 + (at >= mid ? 1 : 0);
    span[at >= mid ? 0 : 1] = mid;
    even = !even;
    if (++bits === 5) { hash += base32[value]; bits = 0; value = 0; }
  }
  return hash;
}

function Visit({ kase, attempt }: { kase: Case; attempt: string }) {
  const { t } = useText();
  const [geo, setGeo] = useState("");
  return <form className="form" onSubmit={async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const digest = await crypto.subtle.digest("SHA-256", await (data.get("photo") as File).arrayBuffer());
    void kase.write("/attempts/" + attempt + "/visit", { found: data.has("found"), heirCodeOk: data.has("heirCodeOk"), geoHash: geo,
      photoSha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("") });
  }}>
    <Field label="photo" wide><input type="file" name="photo" accept="image/*" capture="environment" required /></Field>
    <Field label="locationCode"><input value={geo} onChange={event => setGeo(event.target.value)} pattern="[0-9b-hjkmnp-z]{5,9}" required /></Field>
    <Button kind="quiet" onClick={() => navigator.geolocation.getCurrentPosition(position => setGeo(geohash(position.coords.latitude, position.coords.longitude)))}>⌖ {t("location")}</Button>
    <Check name="found" label="found" /><Check name="heirCodeOk" label="heirCodeOk" />
    <button className="btn" disabled={kase.busy}>{t("recordVisit")}</button>
  </form>;
}

interface Ringing { hint: string; status: string }
export function OutreachTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const toast = useContext(ToastContext);
  const [running, setRunning] = useState(false);
  const [ringing, setRinging] = useState<Ringing[]>([]);
  const [keypad, setKeypad] = useState("");
  const pressKey = async (digits: string) => {
    const reply = await request<{ prompt: string }>(kase.base + "/simulate-step", { body: { attemptToken: keypad, digits } }).catch(() => undefined);
    return reply?.prompt;
  };
  const operator = is("OPERATOR");
  // While a real phone is ringing, ask for the result every few seconds; the case refreshes when a call ends.
  const reload = useRef(kase.reload);
  reload.current = kase.reload;
  const waiting = ringing.length > 0;
  useEffect(() => {
    let live = true;
    const check = async () => {
      const result = await request<{ pending: Ringing[]; finished: string[] }>("/desk/calls/sync", { body: {} }).catch(() => undefined);
      if (!live || !result) return;
      setRinging(result.pending);
      if (result.finished.length) { toast({ tone: "ok", message: t("callEnded") }); reload.current(); }
    };
    void check();
    if (!waiting) return () => { live = false; };
    const timer = setInterval(() => void check(), 4000);
    return () => { live = false; clearInterval(timer); };
  }, [waiting, t, toast]);
  return <div className="stack">
    {operator && <Card><div className="row">
      <Button disabled={kase.busy || !kase.rules} onClick={() => void kase.write("/outreach/start")}>{t("startOutreach")}</Button>
      <Button kind="quiet" disabled={running || waiting || !kase.outreach.length || (!session!.practice && session!.calling !== "live")} onClick={async () => {
        setRunning(true);
        try {
          const made = await request<{ calls: number; live: number }>("/desk/calls", { body: { caseId: kase.id } });
          if (made.live) setRinging(Array.from({ length: made.live }, () => ({ hint: "", status: "queued" })));
          toast({ tone: "ok", message: t("played") + ": " + (made.live || made.calls) });
          kase.reload();
        } catch (error) { toast({ tone: "bad", message: t((error as Error).message) }); }
        finally { setRunning(false); }
      }}>{running ? <span className="spinner" /> : <Icon name="phone" />}{t("playCalls")}</Button>
      {!kase.rules && <span className="muted">{t("RULES_REQUIRED")}</span>}
      {!session!.practice && session!.calling !== "live" && <span className="muted">{t("NO_PHONE_PROVIDER")}</span>}
    </div></Card>}
    {waiting && <div className="live" role="status"><span className="pulse" aria-hidden="true" /><strong>{t("callsLive")}</strong>
      {ringing.map((call, index) => <Badge key={index} tone="info">{call.hint} {t("call_" + call.status)}</Badge>)}</div>}
    {keypad && <TryCall live={pressKey} close={() => { setKeypad(""); kase.reload(); }} />}
    {!kase.outreach.length && <Empty />}
    <div className="grid">{kase.outreach.map(row => {
      const attempts = [...(row.attempts ?? [])].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
      const used = (channel: string) => attempts.filter(item => item.channel === channel).length;
      return <article key={row.personId} className="person">
        {session!.practice && operator && row.attempts && !row.heard && <Button kind="quiet" disabled={kase.busy} onClick={async () => {
          const made = await kase.write<{ attemptToken: string }>("/persons/" + row.personId + "/simulate-call");
          if (made) setKeypad(made.attemptToken);
        }}><Icon name="phone" />{t("keypadCall")}</Button>}
        <div className="row between"><span className="avatar">{row.token}</span><Badge tone={toneFor(row.contactStatus)}>{row.contactStatus ? t(row.contactStatus) : t("protected")}</Badge></div>
        {row.next && <p className="notice notice-warn"><strong>{t("NEXT_LABEL")}:</strong> {t(row.next.code)}{row.next.at ? " · " + day(row.next.at) : ""}</p>}
        {row.attempts ? <>
          {!row.heard && <p className="muted">{t("preconsent")}: {t("smsUsed")} {Math.min(1, used("SMS_HEADSUP"))}/1 · {t("callsUsed")} {Math.min(2, used("PUSH_CALL"))}/2</p>}
          <ol className="timeline">{attempts.map(item => <li key={item.id}><strong>{t(item.channel)}</strong> — {t(item.outcome)}<div className="muted">{day(item.scheduledAt)}</div>
            {item.deliveryConflict && <p className="notice notice-warn" role="alert">{t("smsProviderConflict")} {t(item.deliveryConflict.recorded)} / {t(item.deliveryConflict.provider)}</p>}
            {item.deliveryUncertain && <div className="notice notice-warn"><p>{t(item.channel.startsWith("SMS_") ? "smsUncertain" : "callUncertain")}</p>
              {item.providerReference && <p>{t("callProviderReference")}: <code>{item.providerReference}</code></p>}
              {is("CENTRAL_REVIEWER") && <details><summary>{t(item.channel.startsWith("SMS_") ? "reconcileSms" : "reconcileCall")}</summary><Form busy={kase.busy} submit="save" onSubmit={values => kase.write("/attempts/" + item.id + (item.channel.startsWith("SMS_") ? "/reconcile-sms" : "/reconcile"), { outcome: values.outcome })}>
                <Field label={item.channel.startsWith("SMS_") ? "reconcileSms" : "reconcileCall"}><Select name="outcome" options={item.channel.startsWith("SMS_") ? ["DELIVERED", "UNDELIVERED", "NOT_SENT"] : ["FAILED", "NO_ANSWER", "BUSY", "COMPLETED"]} blank required /></Field>
                <Check name="providerVerified" label="providerVerified" required />
              </Form></details>}</div>}
            {operator && item.channel === "IN_PERSON" && item.outcome === "QUEUED" && <Visit kase={kase} attempt={item.id} />}</li>)}</ol>
        </> : <p className="notice notice-warn">{t("protectedText")} · {t("attemptMade")}</p>}
      </article>;
    })}</div>
  </div>;
}

function Statements({ kase, person }: { kase: Case; person: Person }) {
  const { t } = useText();
  const list = useLoad<{ items: Statement[] }>(kase.base + "/persons/" + person.id + "/statements");
  const latest = list.data?.items.at(-1);
  return <Card title={person.displayToken + " · " + t(person.relation.kin)} actions={<Badge tone={toneFor(person.contactStatus)}>{t(person.contactStatus ?? "UNKNOWN")}</Badge>}>
    <State loading={list.loading} error={list.error} />
    {list.data && !list.data.items.length && <Empty />}
    {list.data?.items.map(row => <div key={row.id} className="stack" style={{ borderTop: "1px solid var(--line)", padding: ".6rem 0", gap: ".3rem" }}>
      <div className="row between"><strong>v{row.version} · {t(row.channel)}</strong><Badge tone={row.status === "RECORDED" ? "ok" : "warn"}>{t(row.status)}</Badge></div>
      <div className="muted">{day(row.createdAt)} · {t(row.identityTierAtTime)}</div>
      {row.answers.map(answer => <div key={answer.itemCode}>{t(answer.itemCode)} <strong>{t(answer.value)}</strong></div>)}
      {row.awaitingSecondPerson && <div className="row"><Badge tone="warn">{t("AWAITING_SECOND_PERSON")}</Badge>
        {is("REVIEWER", "CENTRAL_REVIEWER") && <Button disabled={kase.busy} onClick={async () => { await kase.write("/statements/" + row.id + "/confirm-visit"); list.reload(); }}>{t("confirmVisit")}</Button>}</div>}
      {row.noLegalEffectNote && <p className="notice notice-warn">{t("noLegalEffect")}</p>}
      {row.againstInterest && <p className="notice notice-warn">{t("againstInterest")}</p>}
      <div className="muted">{t("logHash")}: <code>{row.leafHash.slice(0, 24)}…</code></div>
      {row.status === "PENDING_SPOKEN_REVIEW" && row.id === latest?.id && is("CENTRAL_REVIEWER") && <Form busy={kase.busy} submit="reviewSpoken" onSubmit={async values => {
        const result = await kase.write("/statements/" + row.id + "/spoken-review", { answers: Object.entries(values).map(([itemCode, value]) => ({ itemCode, value })) });
        list.reload();
        return result;
      }}>{row.answers.filter(answer => answer.mode === "SPOKEN").map(answer => <label key={answer.itemCode} className="field"><span>{t(answer.itemCode)}</span>
        <Select name={answer.itemCode} options={["NONE", "MISSING_PERSON", "DISPUTE", "YES", "NO"]} /></label>)}</Form>}
    </div>)}
    {is("CENTRAL_REVIEWER") && ["OBJECTION_PENDING", "HEARD_DISPUTED"].includes(person.contactStatus ?? "") && <details><summary>{t("withdrawObjection")}</summary>
      <Form busy={kase.busy} submit="save" onSubmit={async values => { const result = await kase.write("/persons/" + person.id + "/withdraw-objection", { reference: values.reference }); list.reload(); return result; }}>
        <label className="field field-wide"><span>{t("withdrawReference")}</span><input name="reference" minLength={6} maxLength={200} required /></label></Form></details>}
    {is("OPERATOR") && !person.dnc && <details><summary>{t("inPersonTitle")}</summary><Form busy={kase.busy} submit="save" onSubmit={async values => {
      const result = await kase.write("/statements/in-person", { personId: person.id, heirCodeOk: "heirCodeOk" in values, referee: "referee" in values, consent: "consent" in values,
        ...(values.refereeName ? { refereeName: values.refereeName } : {}),
        answers: [{ itemCode: "ANYONE_MISSING", value: values.missing }, { itemCode: "ANYONE_WRONG", value: values.wrong }, { itemCode: "RELINQUISH_WISH", value: values.wish }] });
      list.reload();
      return result;
    }}>
      <label className="field field-wide"><span>{t("ANYONE_MISSING")}</span><Select name="missing" options={["NONE", "MISSING_PERSON", "DISPUTE"]} blank required /></label>
      <label className="field field-wide"><span>{t("ANYONE_WRONG")}</span><Select name="wrong" options={["NONE", "WRONG", "DISPUTE"]} blank required /></label>
      <label className="field field-wide"><span>{t("RELINQUISH_WISH")}</span><Select name="wish" options={["NO", "YES"]} /></label>
      <label className="field field-wide"><span>{t("refereeName")}</span><input name="refereeName" minLength={2} maxLength={80} /></label>
      <Check name="heirCodeOk" label="heirCodeOk" /><Check name="referee" label="referee" /><Check name="consent" label="consentGiven" />
    </Form></details>}
  </Card>;
}

export function StatementsTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const desk = useLoad<{ mode: string }>("/api/health");
  const demo = desk.data?.mode === "HOSTED_FIXTURE" || desk.data?.mode === "EMULATOR";
  return <div className="stack"><p className="notice">{t("statementsNote")}</p>
    {demo && <Card title={t("demoStatementTitle")} tone="warn">
      <p>{t("demoStatementNotice")}</p>
      <details>
        <summary>{t("demoStatementOpen")}</summary>
        <ul>
          <li>{t("ANYONE_MISSING")} <strong>{t("NONE")}</strong></li>
          <li>{t("ANYONE_WRONG")} <strong>{t("NONE")}</strong></li>
          <li>{t("demoStatementReadback")}</li>
          <li>{t("demoStatementConsent")}</li>
        </ul>
      </details>
    </Card>}
    {kase.people.length
      ? <div className="grid">{kase.people.map(person => <Statements key={person.id + kase.ready.version} kase={kase} person={person} />)}</div>
      : <Empty />}
  </div>;
}
