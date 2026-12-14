/** One file, shown to one professional through a link: what is settled, what is open, and their answer. */
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { session } from "./api";
import type { Case } from "./case";
import { Badge, Button, Card, Field, Form, Select, State, useLoad, useSave, useText } from "./ui";

const roles = ["BANK", "APPRAISER", "ADVOCATE", "VILLAGE_ACCOUNTANT", "TALUK_OFFICE", "SURVEYOR", "DOCUMENT_WRITER"];
const rupees = (value: number | null) => value === null ? "—" : "₹" + value.toLocaleString("en-IN");

function LinkCode({ url }: { url: string }) {
  const [image, setImage] = useState("");
  useEffect(() => { void QRCode.toDataURL(url, { margin: 1, width: 240 }).then(setImage); }, [url]);
  return image ? <img className="qr" src={image} width={120} height={120} alt={url} /> : null;
}

export function GuestLinks({ kase }: { kase: Case }) {
  const { t } = useText();
  const found = useLoad<any>(kase.base + "/guest-links");
  const [role, setRole] = useState("BANK");
  const send = async (path: string, body: unknown) => { await kase.write(path, body); found.reload(); };
  return <Card title={t("guestTitle")}>
    <p className="muted">{t("guestIntro")}</p>
    <div className="row"><Field label="guestRole"><Select value={role} onChange={setRole} options={roles} /></Field><Button disabled={kase.busy} onClick={() => void send("/guest-links", { role })}>{t("guestMake")}</Button></div>
    {!found.data ? <State loading={found.loading} error={found.error} /> : <div className="grid">{found.data.links.filter((link: any) => link.open).map((link: any) => { const url = location.origin + "/#/public/guest/" + link.token;
      return <div key={link.token} className="person"><strong>{t(link.role)}</strong><LinkCode url={url} /><a href={url} target="_blank" rel="noreferrer">{t("guestOpen")} ↗</a>
        <Button kind="quiet" disabled={kase.busy} onClick={() => void send("/guest-links/" + link.token + "/end", {})}>{t("guestEnd")}</Button></div>; })}</div>}
    {found.data?.replies.map((reply: any) => <div key={reply.id} className={"notice notice-" + (reply.answer === "GUEST_ACCEPTS" ? "ok" : "warn")}>
      <strong>{t(reply.role)}: {t(reply.answer)}</strong>{reply.needs.length > 0 && <p>{reply.needs.map(t).join(", ")}</p>}{reply.note && <p>{reply.note}</p>}{reply.highestInr && <p>{t("highestFigure")}: <strong>{rupees(reply.highestInr)}</strong>{" "}
        {["REVIEWER", "CENTRAL_REVIEWER"].includes(session!.role) && <Button kind="quiet" disabled={kase.busy} onClick={() => void send("/price/appraisal", { replyId: reply.id })}>{t("takeLower")}</Button>}</p>}<p className="muted">{reply.at.slice(0, 10)} · {t("guestUnproven")}</p></div>)}
  </Card>;
}

export function GuestPage() {
  const { t } = useText();
  const token = location.hash.split("/")[3] ?? "";
  const found = useLoad<any>("/v1/public/guest/" + encodeURIComponent(token));
  const [done, setDone] = useState(false);
  const { save, busy } = useSave(() => setDone(true));
  const [needs, setNeeds] = useState<string[]>([]);
  const file = found.data;
  if (!file) return <State loading={found.loading} error={found.error} />;
  const missing = [...file.papers, ...file.office].filter((row: any) => !row.done);
  return <div className="stack"><h1>{t(file.role)}</h1><p className="notice">{t("guestPrivate")}</p>
    <Card title={file.parcel ? file.parcel.village + " · " + file.parcel.surveyNumber + "/" + file.parcel.hissaNumber : t("guestFile")} tone={file.readiness === "COMPLETE" ? "ok" : "warn"}>
      <p><Badge tone={file.readiness === "COMPLETE" ? "ok" : "warn"}>{t(file.readiness)}</Badge> · {t("confirmedCount")}: {file.heirs.confirmed}/{file.heirs.total} · {t("disputedCount")}: {file.heirs.objecting}</p>
      {file.open.length > 0 && <><h3>{t("stillOpen")}</h3><ul>{file.open.map((code: string) => <li key={code}>{t(code)}</li>)}</ul></>}
      {file.exceptions.length > 0 && <div className="row">{file.exceptions.map((fault: any) => <Badge key={fault.code} tone={fault.blocks ? "bad" : "warn"}>{t(fault.code)}</Badge>)}</div>}
      {file.extent && <p>{t("recExtent")} {file.extent.legalGrossAcres} {t("acresWord")}</p>}
      {file.law && <p><strong>{file.stateName}</strong>: {t(file.law)}</p>}
      {file.cautions?.length > 0 && <ul className="warns">{file.cautions.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>}
      {file.valuationAbstention && <p className="notice notice-warn">{t(file.valuationAbstention)}</p>}
      {file.figures === null && !file.valuationAbstention && <p className="notice notice-warn">{t("guestNoFigures")}</p>}
      {file.figures?.hardBlock && <p className="blocked">{t("hardBlocked")}</p>}
      {file.figures?.withheld && <p className="notice notice-warn">{t("guestWithheld")}</p>}
      {file.figures && !file.figures.hardBlock && !file.figures.withheld && <><p>{rupees(file.figures.lowInr)} – {rupees(file.figures.highInr)} · {t("confidence")}: {t(file.figures.confidenceBand ?? "LOW")}</p>
        <p className="notice notice-warn">{t("valuationHeuristic")}</p><p>{file.figures.verdict}</p>
        {file.guidanceSource && <p>{t("guidanceSource")}: {file.guidanceSource}</p>}
        <p className="muted">{t("salesUsed")}: {file.evidence?.used ?? 0}</p>{file.sales?.map((sale: any, i: number) => <p key={i} className="muted">{sale.deedRef} · {sale.date} · {rupees(sale.priceInr)} · {sale.village ?? "—"} · {sale.landClass ? t(sale.landClass) : "—"} · {sale.source ?? "—"}</p>)}</>}
      {file.role === "APPRAISER" && <><p>{t("guidancePerAcreInr")}: <strong>{rupees(file.ratePerAcreInr)}</strong> · {t("salesUsed")}: {file.evidence?.used ?? 0}</p>
        {file.sales?.map((sale: any, i: number) => <p key={i} className="muted">{sale.deedRef} · {sale.date} · {sale.acres} {t("acresWord")} {sale.guntas} {t("guntas")} · {rupees(sale.priceInr)} · {sale.village ?? "—"} · {sale.landClass ? t(sale.landClass) : "—"} · {sale.source ?? "—"}</p>)}
        {file.range && <p>{rupees(file.range.lowInr)} – {rupees(file.range.highInr)}</p>}</>}
      {file.partition && <><h3>{t("partitionTitle")}</h3><ul>{file.partition.parts.map((part: any) => <li key={part.token}>{part.token}: {part.guntas} {t("guntas")} · {part.where}</li>)}</ul></>}
      <p><strong>{file.disclaimer}</strong></p>
    </Card>
    <Card title={t("guestAnswer")}>{done ? <p className="notice notice-ok" role="status">{t("guestThanks")}</p> : <Form busy={busy} submit="save" onSubmit={values =>
      save("/v1/public/guest/" + encodeURIComponent(token), { answer: values.answer, needs, note: values.note ?? "", ...(values.highest ? { highestInr: Number(values.highest) } : {}) })}>
      {file.role === "APPRAISER" && <Field label="highestFigure"><input name="highest" type="number" min={1} /></Field>}
      <Field label="guestAnswer"><Select name="answer" options={["GUEST_ACCEPTS", "GUEST_NEEDS_MORE", "GUEST_CANNOT"]} /></Field>
      {missing.length > 0 && <fieldset><legend>{t("guestWhatMissing")}</legend>{missing.map((row: any) => <label key={row.code} className="check"><input type="checkbox" checked={needs.includes(row.code)}
        onChange={event => setNeeds(event.target.checked ? [...needs, row.code] : needs.filter(code => code !== row.code))} /><span>{t(row.code)}</span></label>)}</fieldset>}
      <Field label="guestNote" wide><textarea name="note" maxLength={300} /></Field>
    </Form>}</Card>
  </div>;
}
