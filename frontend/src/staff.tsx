import { useEffect, useState } from "react";
import { org, recentCases, request, session, type Approval, type CaseSummary, type Page } from "./api";
import { Pending } from "./case";
import { Badge, Button, Card, day, Empty, Field, Form, Select, State, useCases, useLoad, useSave, useText } from "./ui";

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
  return <div className="stack"><h1>{t("navReview")}</h1><p className="muted">{t("queueNote")}</p>
    <State loading={list.loading || Boolean(list.data && !queue)} error={list.error} />
    {queue && !queue.length && <Empty />}
    {queue?.map(({ row, open }) => <Card key={row.id} title={<code>{row.id.slice(0, 13)}</code>}
      actions={<a href={"#/case/" + row.id + (open.some(item => item.kind === "SUBMIT_TO_VA") ? "/submit" : "/contacts")}>{t("openCase")} →</a>}>
      <Pending approvals={open} tokens={{}} /></Card>)}
  </div>;
}

export function RightsPage() {
  const { t } = useText();
  const [id, setId] = useState("");
  const row = useLoad<{ id: string; kind: string; state: string; dueBy: string; held?: { token: string; contactStatus: string; contactPointKinds: string[]; erased: boolean } }>(id ? org() + "/dsr/" + encodeURIComponent(id) : null);
  const { save, busy } = useSave(row.reload);
  const recent = JSON.parse(localStorage.getItem("dsr") ?? "[]") as string[];
  return <div className="stack"><h1>{t("navRights")}</h1><p className="muted">{t("rightsHint")}</p>
    <Card><Form submit="open" onSubmit={values => { setId(values.id!.trim()); }}><Field label="requestId"><input name="id" required /></Field></Form>
      {recent.length > 0 && <div className="row" style={{ marginTop: ".75rem" }}><span className="muted">{t("recent")}:</span>{recent.map(item => <Button key={item} kind="quiet" onClick={() => setId(item)}>{item.slice(0, 10)}</Button>)}</div>}
    </Card>
    {id && <State loading={row.loading} error={row.error} />}
    {row.data && <Card title={t(row.data.kind)} actions={<Badge tone={row.data.state === "COMPLETED" ? "ok" : "warn"}>{t(row.data.state)}</Badge>}>
      <p>{t("due")}: {row.data.dueBy.slice(0, 10)}</p>
      {row.data.held && <p>{row.data.held.token} · {t(row.data.held.contactStatus)} · {row.data.held.contactPointKinds.join(", ")} {row.data.held.erased && <Badge>{t("erased")}</Badge>}</p>}
      {row.data.kind === "CORRECTION" && row.data.state !== "COMPLETED" && <Button disabled={busy} onClick={() => void save(org() + "/dsr/" + row.data!.id + "/close", { resolution: "CORRECTED" })}>{t("closeCorrection")}</Button>}
    </Card>}
  </div>;
}

export function GrievancePage() {
  const { t } = useText();
  const { save, busy } = useSave();
  return <div className="stack"><h1>{t("navGrievances")}</h1>
    <Card><Form busy={busy} submit="recordGrievance" onSubmit={values => save(org() + "/grievances", values)}>
      <Field label="channel"><Select name="channel" options={["DESK", "LINE"]} /></Field>
      <Field label="category"><Select name="category" options={["NO_CONTACT", "WRONG_PERSON", "OPERATOR_CONDUCT", "FEE", "DATA_RIGHTS", "OTHER"]} /></Field>
      <Field label="caseId"><input name="caseId" /></Field>
      <Field label="note" wide><textarea name="note" rows={3} maxLength={500} /></Field>
    </Form></Card>
  </div>;
}

export function ReportPage() {
  const { t } = useText();
  const metrics = useLoad<{ heirsListed: number; notReachedPercent: number | null; reachBySex: Record<string, { people: number; reachedPercent: number | null }>; grievancesOpen: number; complaintsByCategory: Record<string, number> }>(org() + "/ops/metrics");
  const anomalies = useLoad<{ sharedNumbers: unknown[]; operators: { uid: string; people: number; notReached: number }[] }>(org() + "/ops/anomalies");
  const data = metrics.data;
  return <div className="stack"><h1>{t("navReport")}</h1><State loading={metrics.loading} error={metrics.error} />
    {data && <><div className="tiles">
      {([["heirsListed", data.heirsListed], ["notReachedPct", data.notReachedPercent === null ? "—" : data.notReachedPercent + "%"], ["grievancesOpen", data.grievancesOpen], ["sharedNumbers", anomalies.data?.sharedNumbers.length ?? "…"]] as const)
        .map(([label, value]) => <div key={label} className="tile"><span className="muted">{t(label)}</span><strong>{value}</strong></div>)}
    </div>
    <div className="grid">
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
  return <div className="stack"><h1>{t("navScripts")}</h1><p className="muted">{t("scriptsNote")}</p>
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
  return <div className="stack"><h1>{t("navAdmin")}</h1>
    <Card title={t("staffTitle")}><p className="muted">{t("staffNote")}</p>
      <Form busy={busy} submit="addStaff" onSubmit={async values => {
        const made = await save("/desk/staff", { email: values.email, role });
        if (made) staff.reload();
        return made;
      }}>
        <Field label="email"><input type="email" name="email" required /></Field>
        <Field label="staffRole"><Select value={role} onChange={setRole} options={["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD", "ADMIN", "DLSA_PARTNER"]} /></Field>
      </Form>
      <State loading={staff.loading} error={staff.error} />
      {staff.data && <div className="table"><table><thead><tr><th>{t("email")}</th><th>{t("staffRole")}</th><th>{t("accessColumn")}</th><th /></tr></thead>
        <tbody>{staff.data.items.map(row => <tr key={row.uid}><td>{row.email || row.uid}</td><td>{t(row.role)}</td>
          <td><Badge tone={row.active ? "ok" : "bad"}>{t(row.active ? "activeStaff" : "blocked")}</Badge></td>
          <td>{row.uid !== session!.uid && row.role !== "ADMIN" && <Button kind={row.active ? "danger" : "quiet"} disabled={busy} onClick={() => void (async () => {
            try { await request(org() + "/members/" + row.uid, { method: "PATCH", body: { active: !row.active } }); } finally { staff.reload(); }
          })()}>{t(row.active ? "deactivate" : "reactivate")}</Button>}</td></tr>)}</tbody></table></div>}
    </Card>
    <div className="grid">
      <Card title={t("assignTitle")}><p className="muted">{t("assignNote")}</p>
        <Form busy={busy} submit="assign" onSubmit={values => save(org() + "/cases/" + encodeURIComponent(id.trim()) + "/assign", { staff: workers.filter(row => values["to-" + row.uid]).map(row => row.uid) }, Number(values.version))}>
          <fieldset><legend>{t("assignTo")}</legend>{workers.map(row => <label key={row.uid} className="check"><input type="checkbox" name={"to-" + row.uid} defaultChecked /><span>{row.email || row.uid} · {t(row.role)}</span></label>)}</fieldset>
          <Field label="caseId" wide><input value={id} onChange={event => setId(event.target.value)} list="recent" required /></Field>
          <datalist id="recent">{Object.keys(recent).map(item => <option key={item} value={item} />)}</datalist>
          <Field label="version"><input key={id} type="number" name="version" min={1} defaultValue={recent[id] ?? 1} required /></Field>
        </Form>
      </Card>
      <Card title={t("signLog")}>
        {head.data && <p>{t("latestHead")}: {t("logSize")} <strong>{head.data.size}</strong> · {day(head.data.at)}<br /><code>{head.data.rootHash}</code></p>}
        <Button disabled={busy} onClick={() => void save(org() + "/log/heads", {})}>{t("signLog")}</Button>
      </Card>
    </div>
    <Card title={t("audit")}><State loading={audit.loading} error={audit.error} />
      <div className="table"><table><tbody>{audit.data?.items.map(row => <tr key={row.id}><td>{day(row.occurredAt)}</td><td>{explain(row.kind)}</td><td>{row.actor}</td></tr>)}</tbody></table></div></Card>
  </div>;
}

export function PartnerPage() {
  const { t } = useText();
  const { save, busy } = useSave();
  return <div className="stack"><h1>{t("navPartner")}</h1><p className="muted">{t("partnerNote")}</p>
    <Card><Form busy={busy} submit="freeze" onSubmit={async values => {
      const base = org() + "/cases/" + encodeURIComponent(values.id!.trim());
      return save(base + "/freeze", { reasonCode: values.reasonCode }, Number(values.version));
    }}>
      <Field label="caseId"><input name="id" required /></Field>
      <Field label="version"><input type="number" name="version" min={1} required /></Field>
      <Field label="reason"><Select name="reasonCode" options={["HEIR_OBJECTION", "COERCION_CONCERN", "FRAUD_CONCERN"]} /></Field>
    </Form></Card>
  </div>;
}
