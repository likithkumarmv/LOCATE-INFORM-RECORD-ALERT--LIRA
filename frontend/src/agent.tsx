import { useEffect, useState } from "react";
import type { AgentActivity, Step, Work } from "../../apps/api/agentWork.js";
/** The case agent on screen: one plain sentence, what it did, what it asks a person to press, and real cases like this one. */
import { realCases, situations, type Situation } from "../../packages/domain/v2/realCases.js";
import { session } from "./api";
import { Icon } from "./art";
import type { Case } from "./case";
import { CaseCard } from "./realcases";
import { Button, Card, go, useLoad, useText, Field, Form, Select } from "./ui";

const is = (...roles: string[]) => roles.includes(session!.role);

/** The button that carries out one step, with the person's own permissions. */
export function useDoers(kase: Case, done: () => void = () => {}) {
  const { t } = useText();
  const press = (label: string, run: () => void) => <Button kind="quiet" disabled={kase.busy} onClick={run}>{t(label)}</Button>;
  const open = (tab: string) => press("openIt", () => go("/case/" + kase.id + "/" + tab));
  const send = (path: string) => void kase.write(path).then(done);
  return (code: string) => code === "STEP_RUN_RULES" && is("OPERATOR") ? press("doIt", () => send("/rules/run"))
    : code === "STEP_REACH_HEIRS" && is("OPERATOR") ? press("doIt", () => { if (confirm(t("startCallsSure"))) send("/outreach/start"); })
    : code === "STEP_PROVE_IDENTITY" ? open("contacts")
    : ["STEP_COLLECT_PAPERS", "STEP_SECOND_RATE", "STEP_CLEAR_DEFECT"].includes(code) ? open("land")
    : ["STEP_OFFICE", "STEP_SMALL_LOAN", "STEP_LEGAL_AID", "STEP_MEDIATE"].includes(code) ? open("dossiers") : null;
}

export function AgentCard({ kase }: { kase: Case }) {
  const { t, lang } = useText();
  const allowed = is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER");
  const found = useLoad<{ latest: Work | null; active?: AgentActivity[] | null }>(allowed ? kase.base + "/agent-work" : null);
  const [running, setRunning] = useState(false);
  const active = running || Array.isArray(found.data?.active);
  const reload = found.reload;
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(reload, 1200);
    return () => window.clearInterval(timer);
  }, [active, reload]);
  const doers = useDoers(kase, found.reload);
  if (!allowed) return null;
  const work = found.data?.latest;
  const list = (codes: string[]) => codes.map(code => t(code)).join(", ");
  const activity = found.data?.active ?? (active ? [] : work?.activity ?? []);
  const run = async () => {
    setRunning(true);
    try { await kase.write("/agent-work"); }
    finally { setRunning(false); reload(); }
  };
  const sentence = (step: Step) =>
    step.kind === "WORK_LOOKED" ? t("didLooked") + (step.codes.length ? " " + t("stillOpen") + ": " + list(step.codes) : "")
    : step.kind === "WORK_CHANGED" ? (step.codes.length ? t("didChanged") + " " + step.codes.map(code => (code[0] === "+" ? t("isNew") : t("isGone")) + ": " + (situations[code.slice(1) as Situation]?.[lang === "kn" ? "kn" : "en"] ?? code)).join("; ") : t("didNoChange"))
    : step.kind === "WORK_SEARCHED" ? t("didSearched") + " " + step.codes.length
    : step.kind === "WORK_PLANNED" ? (step.codes.length ? t("didPlanned") + " " + list(step.codes) : t("didPlanEnough"))
    : step.kind === "WORK_ASKED" ? t(step.agent!) + " " + t("didAnswered") + (step.codes.length ? " " + list(step.codes) : " " + t("nothingFound"))
    : t("didStopped") + " " + list(step.codes);
  return <Card title={t("agentTitle")} tone={kase.ready.state === "COMPLETE" ? "ok" : "warn"}
    actions={<Button disabled={kase.busy || active} onClick={() => void run()}><Icon name="assist" />{t("agentRun")}</Button>}>
    <p className="bigline">{kase.ready.state === "COMPLETE" ? t("fileDone") : work?.next[0] ? t("nextIs") + " " + t(work.next[0]) : t("agentNotYet")}</p>
    <section aria-label={t("agentActivity")}>
      <h3>{t("agentActivity")}</h3>
      <p className="muted" role="status">{t(active ? "agentActivityRunning" : activity.length ? "agentActivityLatest" : "agentActivityEmpty")}</p>
      {activity.length > 0 && <ol className="trace">{activity.map((row, i) => <li key={i}>
        <strong>{t(row.agent)}</strong>{" · "}{t("agentActivity_" + row.status)}
        {row.transport && (" · " + t("agentActivity_" + (row.cached ? "CACHE_" : "") + row.transport))}
        {row.elapsedMs !== undefined && (" · " + (row.elapsedMs / 1000).toFixed(1) + " s")}
        {!!row.codes.length && <details><summary>{t("agentActivityDetails")}</summary><p>{list(row.codes)}</p></details>}
      </li>)}</ol>}
    </section>
    {work && <>
      <h3>{t("agentDid")}</h3><ol className="trace">{work.steps.map((step, i) => <li key={i} style={{ animationDelay: i * 120 + "ms" }}>{sentence(step)}</li>)}</ol>
      {work.next.length > 0 && <><h3>{t("agentAsks")}</h3><ol>{work.next.map((code: string) => <li key={code} className="row between"><span><strong>{t(code)}</strong><br />
        <span className="muted">{work.why.find(row => row.code === code)?.[lang === "kn" ? "whyKn" : "whyEn"]}</span></span>{doers(code)}</li>)}</ol></>}
      {work.cases.length > 0 && <details><summary>{t("likeThis")} ({work.cases.length})</summary><div className="grid">{work.cases.map((id: number) => { const item = realCases.find(row => row.id === id); return item && <CaseCard key={id} item={item} />; })}</div></details>}
    </>}
  </Card>;
}

/** Paste what a family member said: anyone spoken of who is not on the list is shown with the exact words. */
export function MissingHeirCard({ kase }: { kase: Case }) {
  const { t } = useText();
  const allowed = is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER");
  const found = useLoad<{ items: { id: string; quote: string; relation: string; sex: string; alive: string; by: string; open: boolean }[] }>(allowed ? kase.base + "/missing-heirs" : null);
  const [last, setLast] = useState<{ count: number; readBy: string }>();
  if (!allowed || !kase.people.length) return null;
  const open = found.data?.items.filter(row => row.open) ?? [];
  return <Card title={t("missTitle")} tone={open.length ? "bad" : undefined}>
    <p>{t("missIntro")}</p>
    <Form busy={kase.busy} submit="missRead" onSubmit={async values => {
      const made = await kase.write<{ count: number; readBy: string }>("/missing-heirs", { statement: values.statement, namesRemoved: "namesRemoved" in values, ...(values.speakerToken ? { speakerToken: values.speakerToken } : {}) });
      if (made) { setLast(made); found.reload(); }
      return made;
    }}>
      <Field label="missSpeaker"><Select name="speakerToken" blank options={kase.people.map(person => person.displayToken)} label={value => value} /></Field>
      <Field label="missSaid" wide><textarea name="statement" rows={3} minLength={10} maxLength={1500} required placeholder={t("missExample")} /></Field>
      <label className="check field-wide"><input type="checkbox" name="namesRemoved" /><span>{t("missNamesOut")}</span></label>
    </Form>
    {last && <p className="notice" role="status">{last.count ? t("missFound") + " " + last.count : t("missNone")} · {t(last.readBy)}</p>}
    {open.map(row => <div key={row.id} className="notice notice-bad"><strong>{t("missWho")} {t(row.relation)}{row.sex !== "UNKNOWN" ? " (" + t("miss_" + row.sex) + ")" : ""}{row.alive === "DEAD" ? " · " + t("miss_DEAD") : ""}</strong>
      <blockquote style={{ margin: ".4rem 0" }}>“{row.quote}”</blockquote>{t("missNext")}</div>)}
  </Card>;
}
