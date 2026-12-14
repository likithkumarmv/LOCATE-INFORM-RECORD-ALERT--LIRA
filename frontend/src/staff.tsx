import { useEffect, useState } from "react";
import { org, recentCases, request, session, type Approval, type CaseSummary, type Page } from "./api";
import { Pending } from "./case";
import { Icon } from "./art";
import { Badge, Button, Card, day, Empty, Field, Form, PageHead, Select, State, Steps, useCases, useLoad, useSave, useText } from "./ui";

export function ReviewPage() {
  const { t } = useText();
  const list = useCases();
  const [queue, setQueue] = useState<{ row: CaseSummary; open: Approval[] }[]>();
  useEffect(() => {
    if (!list.data) return;
    let live = true;
    // shortcut: reads approvals for the newest 20 cases; add an org-wide queue endpoint for real volumes.
    void Promise.all(list.data.slice(0, 20).map(async row => ({ row, open: (await request<{ items: Approval[] }>(org() + "/cases/" + row.id + "/approvals")
      .catch(() => ({ items: [] }))).items.filter(item => item.state === "PENDING") }))).then(all => { if (live) setQueue(all.filter(entry => entry.open.length)); });
    return () => { live = false; };
  }, [list.data]);
  return <div className="stack"><PageHead icon={<Icon name="review" size={26} />} title={t("navReview")} note={t("queueNote")}
    stats={[[t("statCases"), list.data?.length ?? "…"], [t("statWaiting"), queue?.length ?? "…"]]} />
    <div className="split">
      <div className="stack">
        <State loading={list.loading || Boolean(list.data && !queue)} error={list.error} />
        {queue && !queue.length && <Card><Empty /></Card>}
        {queue?.map(({ row, open }) => <Card key={row.id} title={<code>{row.id.slice(0, 13)}</code>}
          actions={<a href={"#/case/" + row.id + (open.some(item => item.kind === "SUBMIT_TO_VA") ? "/submit" : "/contacts")}>{t("openCase")} →</a>}>
          <Pending approvals={open} tokens={{}} /></Card>)}
      </div>
      <Steps title="howTitle2" keys={["review1", "review2", "review3"]} />
    </div>
  </div>;
}

export function RightsPage() {
  const { t } = useText();
  const [id, setId] = useState("");
  const row = useLoad<{ id: string; kind: string; state: string; dueBy: string; held?: { token: string; contactStatus: string; contactPointKinds: string[]; erased: boolean } }>(id ? org() + "/dsr/" + encodeURIComponent(id) : null);
  const { save, busy } = useSave(row.reload);
  const recent = JSON.parse(localStorage.getItem("dsr") ?? "[]") as string[];
  return <div className="stack"><PageHead icon={<Icon name="rights" size={26} />} title={t("navRights")} note={t("rightsHint")} />
    <div className="split"><div className="stack"><Card title={t("requestId")}><Form submit="open" onSubmit={values => { setId(values.id!.trim()); }}><Field label="requestId"><input name="id" required /></Field></Form>
      {recent.length > 0 && <div className="row" style={{ marginTop: ".75rem" }}><span className="muted">{t("recent")}:</span>{recent.map(item => <Button key={item} kind="quiet" onClick={() => setId(item)}>{item.slice(0, 10)}</Button>)}</div>}
    </Card>
    {id && <State loading={row.loading} error={row.error} />}
    {row.data && <Card title={t(row.data.kind)} actions={<Badge tone={row.data.state === "COMPLETED" ? "ok" : "warn"}>{t(row.data.state)}</Badge>}>
      <p>{t("due")}: {row.data.dueBy.slice(0, 10)}</p>
      {row.data.held && <p>{row.data.held.token} · {t(row.data.held.contactStatus)} · {row.data.held.contactPointKinds.join(", ")} {row.data.held.erased && <Badge>{t("erased")}</Badge>}</p>}
      {row.data.kind === "CORRECTION" && row.data.state !== "COMPLETED" && <Button disabled={busy} onClick={() => void save(org() + "/dsr/" + row.data!.id + "/close", { resolution: "CORRECTED" })}>{t("closeCorrection")}</Button>}
    </Card>}
    </div><Steps title="howTitle2" keys={["rights1", "rights2", "rights3"]} /></div>
  </div>;
}

export function GrievancePage() {
  const { t } = useText();
  const { save, busy } = useSave();
  return <div className="stack"><PageHead icon={<Icon name="grievances" size={26} />} title={t("navGrievances")} note={t("grievanceNote")} />
    <div className="split"><Card title={t("recordGrievance")}><Form busy={busy} submit="recordGrievance" onSubmit={values => save(org() + "/grievances", values)}>
      <Field label="channel"><Select name="channel" options={["DESK", "LINE"]} /></Field>
      <Field label="category"><Select name="category" options={["NO_CONTACT", "WRONG_PERSON", "OPERATOR_CONDUCT", "FEE", "DATA_RIGHTS", "OTHER"]} /></Field>
      <Field label="caseId"><input name="caseId" /></Field>
      <Field label="note" wide><textarea name="note" rows={7} maxLength={500} /></Field>
    </Form></Card><Steps title="howTitle2" keys={["grievance1", "grievance2", "grievance3"]} /></div>
  </div>;
}

export function ReportPage() {
  const { t } = useText();
  const metrics = useLoad<{ heirsListed: number; notReachedPercent: number | null; reachBySex: Record<string, { people: number; reachedPercent: number | null }>; grievancesOpen: number; complaintsByCategory: Record<string, number> }>(org() + "/ops/metrics");
  const anomalies = useLoad<{ sharedNumbers: unknown[]; operators: { uid: string; people: number; notReached: number }[] }>(org() + "/ops/anomalies");
  const data = metrics.data;
  return <div className="stack"><PageHead icon={<Icon name="report" size={26} />} title={t("navReport")} note={t("reportNote")}
    stats={data ? [[t("heirsListed"), data.heirsListed], [t("notReachedPct"), data.notReachedPercent === null ? "—" : data.notReachedPercent + "%"], [t("grievancesOpen"), data.grievancesOpen], [t("sharedNumbers"), anomalies.data?.sharedNumbers.length ?? "…"]] : []} />
    <State loading={metrics.loading} error={metrics.error} />
    {data && <><div className="grid">
      <Card title={t("reachBySex")}>{Object.entries(data.reachBySex).filter(([, row]) => row.people).map(([sex, row]) => <div key={sex} style={{ marginBottom: ".75rem" }}>
        <div className="row between"><span>{t(sex)}</span><span>{row.reachedPercent}% · {row.people}</span></div><div className="bar"><i style={{ width: (row.reachedPercent ?? 0) + "%" }} /></div></div>)}</Card>
      <Card title={t("navGrievances")}>{Object.keys(data.complaintsByCategory).length ? <ul>{Object.entries(data.complaintsByCategory).map(([name, count]) => <li key={name}>{t(name)}: {count}</li>)}</ul> : <Empty />}</Card>
      <Card title={t("operatorAlerts")}>{anomalies.data?.operators.length ? <ul>{anomalies.data.operators.map(row => <li key={row.uid}>{row.uid}: {row.notReached}/{row.people}</li>)}</ul> : <Empty />}</Card>
    </div></>}
  </div>;
}

export function ScriptsPage() {
  const { t } = useText();
  const list = useLoad<{ items: { scriptId: string; version: number; lang: string; channel: string; intendedUse: string }[] }>(org() + "/scripts");
  const { save, busy } = useSave(list.reload);
  return <div className="stack"><PageHead icon={<Icon name="scripts" size={26} />} title={t("navScripts")} note={t("scriptsNote")} stats={[[t("published"), list.data?.items.length ?? "…"]]} />
    <div className="grid">
      {session!.role === "CENTRAL_REVIEWER" && <Card title={t("stageScript")}><Form busy={busy} submit="stageScript" onSubmit={values => save(org() + "/scripts", values)}>
        <Field label="scriptId"><input name="scriptId" required /></Field><Field label="language"><Select name="lang" options={["kn", "en"]} /></Field>
        <Field label="channel"><select name="channel"><option>SMS</option><option>IVR</option></select></Field>
        <Field label="intendedUse"><select name="intendedUse">{["FIRST_CONTACT", "REMINDER", "STATEMENT", "STATUS", "ALERT", "SAFETY"].map(value => <option key={value} value={value}>{t("use_" + value)}</option>)}</select></Field>
        <Field label="scriptText" wide><textarea name="text" rows={4} required maxLength={1200} /></Field>
      </Form></Card>}
      <Card title={t("publish")}><Form busy={busy} submit="publish" onSubmit={values => save(org() + "/scripts/" + encodeURIComponent(values.scriptId!) + "/publish", { version: Number(values.version) })}>
        <Field label="scriptId"><input name="scriptId" required /></Field><Field label="version"><input type="number" name="version" min={1} defaultValue={1} required /></Field>
      </Form></Card>
      <Card title={t("published")}>{list.data?.items.length ? <ul>{list.data.items.map(row => <li key={row.scriptId + row.version + row.lang}>{row.scriptId} v{row.version} · {t(row.lang)} · {t(row.channel)}</li>)}</ul> : <Empty />}</Card>
    </div>
  </div>;
}

export function AdminPage() {
  const { t, explain } = useText();
  const audit = useLoad<Page<{ id: string; kind: string; actor: string; occurredAt: string; target?: string }>>(org() + "/audit?limit=25");
  const head = useLoad<{ size: number; rootHash: string; at: string }>(org() + "/log/heads/latest");
  const { save, busy } = useSave(() => { audit.reload(); head.reload(); });
  const staff = useLoad<{ items: { uid: string; role: string; active: boolean; email: string }[] }>("/desk/staff");
  const [role, setRole] = useState("OPERATOR");
  const recent = recentCases();
  const workers = (staff.data?.items ?? []).filter(row => row.active && ["OPERATOR", "REVIEWER"].includes(row.role));
  const [id, setId] = useState(Object.keys(recent).at(-1) ?? "");
  const people = staff.data?.items ?? [];
  const named = (actor: string) => people.find(row => row.uid === actor)?.email.split("@")[0] ?? actor;
  return <div className="stack">
    <PageHead icon={<Icon name="admin" size={26} />} title={t("navAdmin")} note={t("adminNote")} stats={[
      [t("statStaff"), people.length || "…"], [t("activeStaff"), people.filter(row => row.active).length || "…"],
      [t("statRoles"), new Set(people.filter(row => row.active).map(row => row.role)).size || "…"], [t("statLog"), head.data?.size ?? "—"]]} />
    <div className="split">
      <Card title={t("staffTitle")} actions={<span className="muted">{t("staffNote")}</span>}>
        <State loading={staff.loading} error={staff.error} />
        {staff.data && <div className="table"><table className="staff-table"><thead><tr><th>{t("email")}</th><th>{t("staffRole")}</th><th>{t("accessColumn")}</th><th /></tr></thead>
          <tbody>{people.map(row => <tr key={row.uid}><td><span className="who"><i aria-hidden="true">{(row.email || row.uid).slice(0, 1).toUpperCase()}</i>{row.email || row.uid}</span></td><td>{t(row.role)}</td>
            <td><Badge tone={row.active ? "ok" : "bad"}>{t(row.active ? "activeStaff" : "blocked")}</Badge></td>
            <td className="end">{row.uid !== session!.uid && row.role !== "ADMIN" && <Button kind={row.active ? "danger" : "quiet"} disabled={busy} onClick={() => void (async () => {
              try { await request(org() + "/members/" + row.uid, { method: "PATCH", body: { active: !row.active } }); } finally { staff.reload(); }
            })()}>{t(row.active ? "deactivate" : "reactivate")}</Button>}</td></tr>)}</tbody></table></div>}
      </Card>
      <div className="stack">
        <Card title={t("addStaffTitle")}>
          <Form busy={busy} submit="addStaff" onSubmit={async values => {
            const made = await save("/desk/staff", { email: values.email, role });
            if (made) staff.reload();
            return made;
          }}>
            <Field label="email" wide><input type="email" name="email" required /></Field>
            <Field label="staffRole" wide><Select value={role} onChange={setRole} options={["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD", "ADMIN", "DLSA_PARTNER"]} /></Field>
          </Form>
        </Card>
        <Card title={t("signLog")}>
          {head.data ? <p>{t("latestHead")}: {t("logSize")} <strong>{head.data.size}</strong> · {day(head.data.at)}<br /><code>{head.data.rootHash}</code></p> : <p className="muted">{t("logNote")}</p>}
          <Button disabled={busy} onClick={() => void save(org() + "/log/heads", {})}>{t("signLog")}</Button>
        </Card>
      </div>
    </div>
    <div className="split even">
      <Card title={t("assignTitle")}><p className="muted">{t("assignNote")}</p>
        <Form busy={busy} submit="assign" onSubmit={values => save(org() + "/cases/" + encodeURIComponent(id.trim()) + "/assign", { staff: workers.filter(row => values["to-" + row.uid]).map(row => row.uid) }, Number(values.version))}>
          <fieldset><legend>{t("assignTo")}</legend>{workers.map(row => <label key={row.uid} className="check"><input type="checkbox" name={"to-" + row.uid} defaultChecked /><span>{row.email || row.uid} · {t(row.role)}</span></label>)}</fieldset>
          <Field label="caseId" wide><input value={id} onChange={event => setId(event.target.value)} list="recent" required /></Field>
          <datalist id="recent">{Object.keys(recent).map(item => <option key={item} value={item} />)}</datalist>
          <Field label="version"><input key={id} type="number" name="version" min={1} defaultValue={recent[id] ?? 1} required /></Field>
        </Form>
      </Card>
      <Card title={t("audit")}><State loading={audit.loading} error={audit.error} />
        {audit.data && !audit.data.items.length && <Empty />}
        <ol className="activity">{audit.data?.items.map(row => <li key={row.id}><strong>{explain(row.kind)}</strong><span>{named(row.actor)}</span><time>{day(row.occurredAt)}</time></li>)}</ol></Card>
    </div>
  </div>;
}

export function PartnerPage() {
  const { t } = useText();
  const { save, busy } = useSave();
  return <div className="stack"><PageHead icon={<Icon name="partner" size={26} />} title={t("navPartner")} note={t("partnerNote")} />
    <div className="split"><Card title={t("freeze")}><Form busy={busy} submit="freeze" onSubmit={async values => {
      const base = org() + "/cases/" + encodeURIComponent(values.id!.trim());
      return save(base + "/freeze", { reasonCode: values.reasonCode }, Number(values.version));
    }}>
      <Field label="caseId"><input name="id" required /></Field>
      <Field label="version"><input type="number" name="version" min={1} required /></Field>
      <Field label="reason"><Select name="reasonCode" options={["HEIR_OBJECTION", "COERCION_CONCERN", "FRAUD_CONCERN"]} /></Field>
    </Form></Card><Steps title="howTitle2" keys={["freeze1", "freeze2", "freeze3"]} /></div>
  </div>;
}
