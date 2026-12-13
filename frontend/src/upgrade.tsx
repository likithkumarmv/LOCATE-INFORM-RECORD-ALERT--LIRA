/** Screens for the upgrade: land and price, record scanning, fees, sealed dossiers, extra agents and the two public pages. */
import { useContext, useEffect, useRef, useState, type PointerEvent as Press } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { stateCodes, stateName, type StateCode } from "../../packages/domain/v2/states.js";
import { org, request, session, type Person } from "./api";
import { Icon } from "./art";
import type { Case } from "./case";
import { Land } from "./land";
import { GuestLinks } from "./guest";
import { fromHectare } from "../../packages/domain/v2/paperwork.js";
import { DisputeCard, InheritanceApplication, ObjectionLetter, PartitionCard } from "./papers";
import { useDoers } from "./agent";
import { celebrate } from "./motion";
import { Badge, Button, Card, Check, Empty, Field, Form, Select, State, ToastContext, useLoad, useSave, useText } from "./ui";

const is = (...roles: string[]) => roles.includes(session!.role);
const rupees = (value: number | null | undefined) => value === null || value === undefined ? "—" : "₹" + value.toLocaleString("en-IN");

/* eslint-disable @typescript-eslint/no-explicit-any -- the upgrade view is one server document; the server validates every write. */
type View = any;
const useView = (kase: Case) => {
  const view = useLoad<View>(kase.base + "/upgrades");
  const write = async (path: string, body: unknown = {}) => { const done = await kase.write(path, body); view.reload(); return done; };
  return { view, write };
};
const flagsOf = (names: string[], values: Record<string, string>) => Object.fromEntries(names.map(name => [name, values[name] === "on"]));
const numbers = (names: string[], values: Record<string, string>) => Object.fromEntries(names.map(name => [name, Number(values[name] ?? 0)]));

function Figure({ label, value, big }: { label: string; value: string; big?: boolean }) {
  const { t } = useText();
  return <div className={"tile" + (big ? " tile-big" : "")}><span className="muted">{t(label)}</span><strong>{value}</strong></div>;
}

/** The parcel drawn to scale: what is productive, what is kharab, and where the two records disagree. */
function Plot({ r }: { r: any }) {
  const { t } = useText();
  const total = Math.max(r.rtcAcres, r.akarbandAcres, 0.001);
  const parts = [
    ["netArea", Math.max(0, r.legalGrossAcres - r.kharabAAcres - r.kharabBAcres), "#f0cb5c"],
    ["kharabA", r.kharabAAcres, "#c8854f"], ["kharabB", r.kharabBAcres, "#d0553a"], ["mismatchStrip", Math.abs(r.rtcAcres - r.akarbandAcres), "#57bcc9"],
  ] as const;
  return <div className="stack">
    <div className="plot" role="img" aria-label={t("plotMap")}>{parts.filter(([, size]) => size > 0).map(([name, size, colour]) =>
      <i key={name} style={{ flexGrow: size / total, background: colour }} title={t(name)}><span>{size.toFixed(2)}</span></i>)}</div>
    <div className="row">{parts.map(([name, size, colour]) => <span key={name} className="key"><i style={{ background: colour }} />{t(name)}: {size.toFixed(3)}</span>)}</div>
  </div>;
}

const paperNames = ["deathCertificate", "predeceasedProof", "treeAffidavit", "heirIdsSeen", "signedRtc", "mutationHistory", "motherDeed", "sketch11E", "cersaiSearch", "chargeChecked", "courtSearch", "actualUseSeen", "akarbandTippan", "registrable", "ptclPermission", "minorCourtOrder"];
const stepNames = ["vaVerified", "form12Entered", "form21Notice", "riReport", "tahsildarOrder"];
const defectNames = ["civilSuit", "unregisteredWill", "inamUnregranted", "gomala", "bagairHukum", "tenancyBar", "unsurveyedPaiki", "needsConversion", "boundaryDispute"];
function Ticks({ rows, mh }: { rows: { code: string; done: boolean; office: string }[]; mh?: boolean }) {
  const { t } = useText();
  const name = (code: string) => mh && t("mh_" + code) !== "mh_" + code ? t("mh_" + code) : t(code);
  return <ul className="ticks">{rows.map(row => <li key={row.code} className={row.done ? "yes" : "no"}><span aria-hidden="true">{row.done ? "✓" : "○"}</span>{name(row.code)}<small>{name(row.office)}</small></li>)}</ul>;
}

/** What the offices and a bank's advocate will ask for, and what would stop the file outright. */
function Readiness({ data, write, busy, edit }: { data: View; write: (path: string, body: unknown) => Promise<unknown>; busy: boolean; edit: boolean }) {
  const { t } = useText();
  const all = [...data.checklist.papers, ...data.checklist.office];
  const done = all.filter((row: { done: boolean }) => row.done).length;
  return <Card title={t("filingTitle")} tone={data.exceptions.some((fault: { blocks: boolean }) => fault.blocks) || data.treeMismatch ? "bad" : undefined}
    actions={<Badge tone={done === all.length ? "ok" : "warn"}>{done}/{all.length}</Badge>}>
    {data.treeMismatch && <p className="blocked" role="alert">{t("FAMILY_TREE_MISMATCH")}</p>}
    {data.exceptions.length > 0 && <div className="row">{data.exceptions.map((fault: { code: string; blocks: boolean }) => <Badge key={fault.code} tone={fault.blocks ? "bad" : "warn"}>{t(fault.code)}</Badge>)}</div>}
    <div className="grid"><div><h3>{t("papersTitle")}</h3><Ticks rows={data.checklist.papers} mh={data.jurisdiction.state === "MH"} /></div><div><h3>{t("officeTitle")}</h3><Ticks rows={data.checklist.office} mh={data.jurisdiction.state === "MH"} /></div></div>
    <p className="notice">{t("mutationNote")}</p>
    {([["sinceForm21", data.elapsed.form21], ["sinceOrder", data.elapsed.order]] as const).map(([label, days]) => days !== null && <p key={label} className="notice notice-warn">{t(label)}: <strong>{days}</strong>. {t("confirmLastDate")}</p>)}
    {edit && <details><summary>{t("updateFiling")}</summary><Form busy={busy} submit="save" onSubmit={values => write("/filing", {
      ...Object.fromEntries([...paperNames, ...stepNames, ...defectNames].map(name => [name, values[name] === "on"])),
      ...(values.treeAttestationNo ? { treeAttestationNo: values.treeAttestationNo } : {}), ...(values.treeMembers ? { treeMembers: Number(values.treeMembers) } : {}),
      ...(values.ecYears ? { ecYears: Number(values.ecYears) } : {}),
      ...(values.earlierSketches ? { earlierSketches: Number(values.earlierSketches) } : {}),
      ...(values.bankReply ? { bankReply: values.bankReply } : {}), ...(values.bankNote ? { bankNote: values.bankNote } : {}),
      ...(values.form21Date ? { form21Date: values.form21Date } : {}), ...(values.orderDate ? { orderDate: values.orderDate } : {}) })}>
      <Field label="treeAttestationNo"><input name="treeAttestationNo" maxLength={40} defaultValue={data.filing.treeAttestationNo} /></Field>
      <Field label="treeMembers"><input name="treeMembers" type="number" min={1} max={100} defaultValue={data.filing.treeMembers} /></Field>
      <Field label="ecYears"><input name="ecYears" type="number" min={0} max={60} defaultValue={data.filing.ecYears} /></Field>
      <Field label="earlierSketches"><input name="earlierSketches" type="number" min={0} max={50} defaultValue={data.filing.earlierSketches} /></Field>
      <Field label="bankReply"><select name="bankReply" defaultValue={data.filing.bankReply ?? ""}><option value="">—</option>{["BANK_ACCEPTED", "BANK_ASKED_MORE", "BANK_REFUSED"].map(code => <option key={code} value={code}>{t(code)}</option>)}</select></Field>
      <Field label="bankNote"><input name="bankNote" maxLength={200} defaultValue={data.filing.bankNote} /></Field>
      <Field label="form21Date"><input name="form21Date" type="date" defaultValue={data.filing.form21Date} /></Field>
      <Field label="orderDate"><input name="orderDate" type="date" defaultValue={data.filing.orderDate} /></Field>
      {([["papersTitle", paperNames], ["officeTitle", stepNames], ["defectsTitle", defectNames]] as const).map(([title, names]) =>
        <fieldset key={title}><legend>{t(title)}</legend>{names.map(name => <Check key={name} name={name} label={name} defaultChecked={data.filing[name]} />)}</fieldset>)}
    </Form></details>}
  </Card>;
}

/** Who answered, and how sure the desk can be. */
function Assurance({ heirs }: { heirs: { token: string; assurance: string }[] }) {
  const { t } = useText();
  return <Card title={t("assuranceTitle")}><p className="muted">{t("LIMIT_PHONE")}</p>
    <div className="row">{heirs.map(heir => <Badge key={heir.token} tone={heir.assurance === "VISIT_TWO_STAFF" ? "ok" : heir.assurance === "PHONE_ONLY" ? "warn" : "bad"}>{heir.token}: {t(heir.assurance)}</Badge>)}</div></Card>;
}

const saleRows = [0, 1, 2, 3, 4];

export function LandTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const { view, write } = useView(kase);
  const toast = useContext(ToastContext);
  const [pin, setPin] = useState<{ lat: number; lng: number; accuracyMeters: number }>();
  const [registry, setRegistry] = useState("");
  const [state, setState] = useState("");
  const neo = useSave();
  const doers = useDoers(kase, view.reload);
  const [graphed, setGraphed] = useState<{ people: number; throughDeceased: string[] }>();
  const data = view.data;
  if (!data) return <State loading={view.loading} error={view.error} />;
  const spatial = data.spatial, profile = data.profile, result = data.result, rec = data.reconciliation, edit = is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER");
  const record = registry || profile.landRegistryType;
  const mh = data.jurisdiction.state === "MH";
  const areOf = (given: { acres: number; guntas: number; annas: number }) => (given.acres * 40 + given.guntas + given.annas / 16) * 1.011714;
  const extent = (name: string, given?: { acres: number; guntas: number; annas: number }) => mh ? <fieldset><legend>{t(name)}</legend>
    <Field label="hectare"><input name={name + "_hectare"} type="number" min={0} max={4000} defaultValue={given ? Math.floor(areOf(given) / 100) : ""} required /></Field>
    <Field label="are"><input name={name + "_are"} type="number" min={0} max={99.99} step="0.01" defaultValue={given ? +(areOf(given) % 100).toFixed(2) : ""} required /></Field></fieldset>
  : <fieldset><legend>{t(name)}</legend>
    {(["acres", "guntas", "annas"] as const).map(part => <Field key={part} label={part}><input name={name + "_" + part} type="number" min={0} max={part === "acres" ? 10000 : part === "guntas" ? 39 : 15} defaultValue={given?.[part] ?? 0} required /></Field>)}</fieldset>;
  return <div className="stack">
    <Card title={t("nextTitle")} tone="ok"><ol>{data.next.map((code: string) => <li key={code} className="row between"><span>{t(code)}</span>{doers(code)}</li>)}</ol>
      {is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER") && <Button disabled={kase.busy} onClick={async () => { await write("/agents", { agent: "case_planner" }); location.hash = "#/case/" + kase.id + "/assist"; }}><Icon name="assist" />{t("runAgents")}</Button>}<p className="muted">{t("nextNote")}</p>
      <Button kind="quiet" onClick={() => {
        // A file for a lender's system: parcel, extent, figures and counts. No name or number is in the view to begin with.
        const out = { ulpin: profile.ulpin ?? null, fruitsFarmerId: profile.fruitsFarmerId ?? null, parcel: data.parcel, extent: rec, figures: result?.hardBlock || !data.complete ? null : result, heirs: data.heirs, exceptions: data.exceptions, checkedAt: data.checkedAt, disclaimer: data.disclaimer };
        const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" })); link.download = "lira-lender.json"; link.click(); URL.revokeObjectURL(link.href);
      }}>{t("lenderFile")}</Button>
      <Button kind="quiet" onClick={() => {
        // The same family as a graph, tokens only, ready to paste into Neo4j.
        const nodes = kase.people.map((person: any) => "CREATE (" + person.displayToken + ":Person {token:'" + person.displayToken + "', name:'" + person.displayToken + "', kin:'" + person.relation.kin + "', alive:'" + person.alive + "'})");
        const links = kase.people.map((person: any) => { const parent: any = kase.people.find((other: any) => other.id === person.branchOf); return "CREATE (" + person.displayToken + ")-[:" + (parent ? "CHILD_OF]->(" + parent.displayToken : "HEIR_OF]->(deceased") + ")"; });
        const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([["CREATE (deceased:Person {token:'DECEASED', name:'DECEASED'})", ...nodes, ...links].join("\n") + ";"], { type: "text/plain" })); link.download = "lira-family.cypher"; link.click(); URL.revokeObjectURL(link.href);
      }}>{t("familyGraph")}</Button>
      <Button disabled={neo.busy} onClick={async () => { const done = await neo.save<{ people: number; throughDeceased: string[] }>(kase.base + "/graph", {}); if (done) setGraphed(done); }}>{t("sendGraph")}</Button>
      {graphed && <p className="notice notice-ok" role="status">{t("graphSent")}: {graphed.people}. {graphed.throughDeceased.length > 0 && <>{t("throughDeceased")}: <strong>{graphed.throughDeceased.join(", ")}</strong></>}</p>}</Card>
    <Card title={t("lawTitle") + ": " + data.jurisdiction.name} tone={data.jurisdiction.needsAdvocate ? "warn" : "ok"}>
      <p><strong>{t(data.jurisdiction.law)}</strong></p>{data.jurisdiction.notes.length > 0 && <ul className="warns">{data.jurisdiction.notes.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>}
      {data.jurisdiction.needsAdvocate && <p className="notice notice-warn">{t("lawAdvocate")}</p>}
      {data.jurisdiction.recordName && <p>{t("recordCalled")}: <strong>{data.jurisdiction.recordName}</strong></p>}
      {data.digipin && <p>DIGIPIN: <code>{data.digipin}</code></p>}</Card>
    {/* The government's own page, opened in a new tab. Nothing is fetched into LiRA: staff read it and type what they saw. */}
    <Card title={t("bhoomiTitle")} actions={<a className="btn" href={mh ? "https://bhulekh.mahabhumi.gov.in/" : "https://landrecords.karnataka.gov.in/Service2/"} target="_blank" rel="noreferrer">{t(mh ? "mahaOpen" : "bhoomiOpen")} ↗</a>}>
      {data.parcel && <div className="row">{["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"].map(name => <Badge key={name}>{t(name)}: {data.parcel[name]}</Badge>)}</div>}
      <p className="muted">{t("bhoomiNote")}</p>
    </Card>
    <Readiness data={data} write={write} busy={kase.busy} edit={edit} />
    <Assurance heirs={data.heirs} />
    {rec && <Card title={t("plotMap")} actions={<Badge tone={rec.recommendedSurveyRoute === "NONE" ? "ok" : "warn"}>{t(rec.recommendedSurveyRoute === "NONE" ? "NONE_ROUTE" : rec.recommendedSurveyRoute)}</Badge>}>
      <Land className="night parcel3d" nodes={[]} center="" onSelect={() => undefined} parcel={(() => {
        const total = Math.max(rec.rtcAcres, rec.akarbandAcres, 0.001);
        return [[rec.legalGrossAcres - rec.kharabAAcres - rec.kharabBAcres, 0xf0cb5c], [rec.kharabAAcres, 0xc8854f], [rec.kharabBAcres, 0xd0553a], [Math.abs(rec.rtcAcres - rec.akarbandAcres), 0x57bcc9]]
          .filter(([size]) => size! > 0).map(([size, colour]) => ({ share: size! / total, colour: colour! }));
      })()} />
      <Plot r={rec} />
      <div className="tiles" style={{ marginTop: "1rem" }}>
        <Figure label="legalGrossAcres" value={String(rec.legalGrossAcres)} /><Figure label="effectiveProductiveAcres" value={String(rec.effectiveProductiveAcres)} />
        <Figure label="extentMismatch" value={(rec.extentMismatchPct * 100).toFixed(1) + "%"} />
      </div>
      {rec.flags.map((code: string) => <p key={code} className="notice notice-bad">{t(code)}</p>)}
    </Card>}

    <Card title={t("readinessPrice")} tone={result?.hardBlock ? "bad" : undefined}>
      {result?.hardBlock && <p className="blocked" role="alert">{t("hardBlocked")}</p>}
      {result?.capped && <p className="notice notice-warn">{t("appraiserCapped")}</p>}
      {result && !result.hardBlock && !data.complete && <p className="notice notice-warn">{t("notForLender")}</p>}
      {result && !result.hardBlock && <div className="stack">
        <div className="range" role="img" aria-label={t("adjusted")}>
          {([["distress", result.distressLowInr, "#e0764f"], ["realizable", result.realizableMidInr, "#f0cb5c"], ["adjusted", result.adjustedHighInr, "#57bcc9"]] as const).map(([name, value, colour]) =>
            <div key={name}><i style={{ width: Math.max(4, result.adjustedHighInr ? value / result.adjustedHighInr * 100 : 0) + "%", background: colour }} /><span>{t(name)}</span><strong>{rupees(value)}</strong></div>)}
        </div>
        <div className="tiles">
          <Figure label="guidanceFloor" value={rupees(result.guidanceFloorInr)} /><Figure label="equity" value={rupees(result.netRealizableEquityInr)} />
          <Figure label="safeLoan" value={rupees(result.safeLoanCeilingInr)} big />
          <div className="tile"><span className="muted">{t("confidence")}</span><div className="ringmeter" style={{ "--p": result.confidenceScore } as React.CSSProperties}><span>{result.confidenceScore}</span></div><span className="muted">{t(result.confidenceBand)}</span></div>
        </div>
        {Object.keys(result.haircuts).length > 0 && <div className="row"><strong>{t("defects")}:</strong>{Object.entries(result.haircuts).map(([name, part]) => <Badge key={name} tone="bad">{t(name)} −{Math.round(Number(part) * 100)}%</Badge>)}</div>}
      </div>}
      {result && <><p><strong>{result.lenderVerdict}</strong></p><h3>{t("rails")}</h3><ul>{result.creditRailRecommendations.map((line: string) => <li key={line}>{line}</li>)}</ul></>}
      <ul className="warns">{data.priceWarnings.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>
      {data.transferCost && <p>{t("transferCost")}: <strong>{rupees(data.transferCost.inr)}</strong> ({data.transferCost.percent}%)</p>}
      <p className="notice">{t("checkKaveri")}</p>
      {data.evidence && <div className="stack"><p><strong>{t("salesUsed")}: {data.evidence.used}</strong>{data.evidence.ignored > 0 && <> · {t("salesIgnored")}: {data.evidence.ignored}</>}
        {data.evidence.medianPerAcreInr !== null && <> · {t("middlePrice")}: {rupees(data.evidence.medianPerAcreInr)}</>}{data.evidence.from && <> · {data.evidence.from} – {data.evidence.to}</>}</p>
        {data.evidence.scattered && <p className="notice notice-warn">{t("salesScattered")}</p>}
        {data.price.sales?.map((sale: any, i: number) => <p key={i} className="muted">{sale.deedRef} · {sale.date} · {sale.acres}.{sale.guntas} · {rupees(sale.priceInr)}{sale.related && <> · {t("familySale")}</>}</p>)}</div>}
      {is("OPERATOR", "REVIEWER") && <Form busy={kase.busy} submit="workOut" onSubmit={values => write("/price", { guidancePerAcreInr: Number(values.guidancePerAcreInr), guidanceSource: values.guidanceSource,
        sales: saleRows.flatMap(i => values["deed" + i] ? [{ deedRef: values["deed" + i], date: values["date" + i] ?? "", acres: Number(values["acres" + i] ?? 0), guntas: Number(values["guntas" + i] ?? 0),
          priceInr: Number(values["paid" + i] ?? 0), related: values["related" + i] === "on" }] : []) })}>
        <Field label="guidancePerAcreInr"><input name="guidancePerAcreInr" type="number" min={1} required defaultValue={data.price?.guidancePerAcreInr} /></Field>
        <Field label="guidanceSource"><input name="guidanceSource" maxLength={160} required defaultValue={data.price?.guidanceSource} /></Field>
        {saleRows.map(i => { const sale = data.price?.sales?.[i]; return <fieldset key={i}><legend>{t("saleNearby")} {i + 1}</legend>
          <Field label="deedNumber"><input name={"deed" + i} maxLength={40} defaultValue={sale?.deedRef} /></Field><Field label="saleDate"><input name={"date" + i} type="date" defaultValue={sale?.date} /></Field>
          <Field label="acres"><input name={"acres" + i} type="number" min={0} max={10000} defaultValue={sale?.acres} /></Field><Field label="guntas"><input name={"guntas" + i} type="number" min={0} max={39} defaultValue={sale?.guntas} /></Field>
          <Field label="amountPaid"><input name={"paid" + i} type="number" min={1} defaultValue={sale?.priceInr} /></Field><Check name={"related" + i} label="familySale" defaultChecked={sale?.related} /></fieldset>; })}
      </Form>}
      {data.price && !data.price.approvedBy && <p className="notice notice-warn">{t("awaitingSecondRate")}</p>}
      {data.price && !data.price.approvedBy && is("REVIEWER", "CENTRAL_REVIEWER") && <Form busy={kase.busy} submit="confirmRate" onSubmit={values => write("/price/approve", { guidancePerAcreInr: Number(values.rateRead) })}>
        <Field label="rateRead"><input name="rateRead" type="number" min={1} required /></Field>
      </Form>}
      <p className="muted">{t("notPrice")}</p>
    </Card>

    <Card title={t("buyoutTitle")}>{data.buyout ? <div className="tiles">
      <Figure label="perShare" value={data.buyout.bandPerShareInr.map(rupees).join(" · ")} />
      <div className="tile"><span className="muted">{t("partitionDeed")}</span><strong className="small">{t("stamp")} {rupees(data.buyout.partitionDeed.stampDutyInr)} · {t("registration")} {rupees(data.buyout.partitionDeed.registrationInr)}</strong></div>
      <div className="tile"><span className="muted">{t("releaseDeed")}</span><strong className="small">{t("stamp")} {rupees(data.buyout.familyReleaseDeed.stampDutyInr)} · {t("registration")} {rupees(data.buyout.familyReleaseDeed.registrationInr)}</strong></div>
      <p className="muted">{data.buyout.note}</p></div> : <Empty>{t("needTwo")}</Empty>}</Card>

    {edit && <Card title={t("survey")}><Form busy={kase.busy} submit="saveLand" onSubmit={values => {
      const part = (name: string) => mh ? fromHectare(Number(values[name + "_hectare"] ?? 0), Number(values[name + "_are"] ?? 0))
        : ({ acres: Number(values[name + "_acres"] ?? 0), guntas: Number(values[name + "_guntas"] ?? 0), annas: Number(values[name + "_annas"] ?? 0) });
      const ids = ["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"];
      return write("/spatial", { rtcGross: part("rtc"), akarbandGross: part("akarband"), ...numbers(["kharabAGuntas", "kharabBGuntas", "col11EncumbranceInr"], values),
        ...flagsOf(["hissaDemarcated", "multiOwner", "ptclGrantFlag", "col12CultivatorMismatch"], values), soilClass: values.soilClass, irrigation: values.irrigation, roadAccess: values.roadAccess,
        ...(record === "ESWATHU_GP" ? { eswathuForm: values.eswathuForm } : {}), ...(pin ? { dishaankGpsPin: pin } : {}),
        ...(ids.every(name => values[name]) ? { parcel: Object.fromEntries(ids.map(name => [name, values[name]])) } : {}) });
    }}>
      {extent("rtc", spatial?.rtcGross)}{extent("akarband", spatial?.akarbandGross)}
      {(["kharabAGuntas", "kharabBGuntas", "col11EncumbranceInr"] as const).map(name => <Field key={name} label={name}><input name={name} type="number" min={0} defaultValue={spatial?.[name] ?? 0} required /></Field>)}
      <Field label="soilClass"><Select name="soilClass" options={["DRY", "WET", "GARDEN"]} /></Field>
      <Field label="irrigation"><Select name="irrigation" options={["RAINFED", "BOREWELL", "TANK", "CANAL_PERENNIAL"]} /></Field>
      <Field label="roadAccess"><Select name="roadAccess" options={["VILLAGE_TAR", "CART_TRACK", "SH", "NH", "LANDLOCKED"]} /></Field>
      {record === "ESWATHU_GP" && <Field label="eswathuForm"><Select name="eswathuForm" options={["FORM_9_11A", "FORM_11B"]} /></Field>}
      <Check name="hissaDemarcated" label="hissaDemarcated" defaultChecked={spatial?.hissaDemarcated ?? true} /><Check name="multiOwner" label="multiOwner" defaultChecked={spatial?.multiOwner} />
      <Check name="ptclGrantFlag" label="ptclGrantFlag" defaultChecked={spatial?.ptclGrantFlag} /><Check name="col12CultivatorMismatch" label="col12CultivatorMismatch" defaultChecked={spatial?.col12CultivatorMismatch} />
      <fieldset><legend>{t("parcelId")}</legend>{["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"].map(name => <Field key={name} label={name}><input name={name} maxLength={60} defaultValue={spatial?.parcel?.[name]} /></Field>)}</fieldset>
      <Button kind="quiet" onClick={() => navigator.geolocation?.getCurrentPosition(at => { setPin({ lat: at.coords.latitude, lng: at.coords.longitude, accuracyMeters: at.coords.accuracy }); toast({ tone: "ok", message: t("gpsDone") }); })}>
        <Icon name="public" />{t(pin || spatial?.dishaankGpsPin ? "gpsDone" : "gpsPin")}</Button>
    </Form></Card>}

    <Card title={t("gatesTitle")} tone={data.gates.mediationEligible ? "ok" : "warn"}>
      <p><strong>{t(data.gates.mediationEligible ? "mediationOk" : "mediationNo")}</strong></p>
      <div className="row">{data.gates.mediationBlockReasons.map((code: string) => <Badge key={code} tone="bad">{t(code)}</Badge>)}</div>
      <ul>{data.gates.warnings.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>
      {edit && <details><summary>{t("landFacts")}</summary><Form busy={kase.busy} submit="save" onSubmit={values => write("/land-profile", { landRegistryType: values.landRegistryType,
        ...(values.ulpin ? { ulpin: values.ulpin } : {}), ...(values.fruitsFarmerId ? { fruitsFarmerId: values.fruitsFarmerId } : {}),
        state: values.state, ...flagsOf(["scheduledTribe", "agricultural", "forgerySuspected", "notarisedRelinquishment", "willShareOverOneThird", "deceasedUnmutated"], values) })}>
        <Field label="landRegistryType"><Select name="landRegistryType" options={["BHOOMI_RTC", "ESWATHU_GP", "EAASTHI_URBAN"]} value={record} onChange={setRegistry} /></Field>
        <Field label="stateName"><Select name="state" options={stateCodes} value={state || profile.state || "KA"} onChange={setState} label={code => stateName(code as StateCode)} /></Field>
        <Field label="ulpin"><input name="ulpin" pattern="[A-Za-z0-9]{14}" defaultValue={profile.ulpin} /></Field>
        <Field label="fruitsFarmerId"><input name="fruitsFarmerId" maxLength={30} defaultValue={profile.fruitsFarmerId} /></Field>
        {["scheduledTribe", "agricultural", "forgerySuspected", "notarisedRelinquishment", "willShareOverOneThird", "deceasedUnmutated"].map(name => <Check key={name} name={name} label={name} defaultChecked={profile[name]} />)}
      </Form></details>}
    </Card>
    <PartitionCard kase={kase} data={data} write={write} />
    <DisputeCard kase={kase} data={data} write={write} />
    <Holds kase={kase} data={data} write={write} />
  </div>;
}

function Holds({ data, write, kase }: { data: View; write: (path: string) => Promise<unknown>; kase: Case }) {
  const { t } = useText();
  if (!data.holds.length) return null;
  return <Card title={t("holdsTitle")} tone="bad">{data.holds.map((hold: any) => <div key={hold.id} className="row between">
    <span>{t(hold.code)}</span>{hold.expiresAt && !hold.releasedAt && is("CENTRAL_REVIEWER", "SAFETY_LEAD") && <Button kind="quiet" disabled={kase.busy} onClick={() => void write("/holds/" + hold.id + "/keep")}>{t("keepHold")}</Button>}{hold.releasedAt ? <Badge tone="ok">{t("released")}</Badge> : is("CENTRAL_REVIEWER", "SAFETY_LEAD") ? <Button kind="quiet" disabled={kase.busy} onClick={() => void write("/holds/" + hold.id + "/release")}>{t("release")}</Button> : <Badge tone="bad">{t("HOLD")}</Badge>}
  </div>)}</Card>;
}

/** Draw black boxes on the picture before anything is sent: the unmasked image stays in this browser tab. */
function Masker({ onReady }: { onReady: (image: { base64: string; mime: string } | null) => void }) {
  const { t } = useText();
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<HTMLImageElement | null>(null);
  const [boxes, setBoxes] = useState<number[][]>([]);
  const [drawing, setDrawing] = useState<number[]>();
  const [loaded, setLoaded] = useState(false);
  const paint = (all: number[][]) => {
    const image = picture.current, view = canvas.current;
    if (!image || !view) return;
    const g = view.getContext("2d")!;
    g.drawImage(image, 0, 0, view.width, view.height);
    g.fillStyle = "#000000";
    for (const [x, y, w, h] of all) g.fillRect(x!, y!, w!, h!);
  };
  const at = (event: Press<HTMLCanvasElement>) => {
    const view = canvas.current!, box = view.getBoundingClientRect();
    return [(event.clientX - box.left) * view.width / box.width, (event.clientY - box.top) * view.height / box.height] as const;
  };
  useEffect(() => {
    paint(drawing ? [...boxes, drawing] : boxes);
    if (loaded && !drawing) onReady({ base64: canvas.current!.toDataURL("image/jpeg", 0.85).split(",")[1]!, mime: "image/jpeg" });
  }, [boxes, drawing, loaded]); // eslint-disable-line react-hooks/exhaustive-deps -- repaint follows the boxes.
  return <div className="stack">
    <Field label="chooseImage"><input type="file" accept="image/png,image/jpeg" capture="environment" onChange={event => {
      const file = event.target.files?.[0];
      setLoaded(false); setBoxes([]); onReady(null);
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
          picture.current = image;
          canvas.current!.width = Math.round(image.width * scale); canvas.current!.height = Math.round(image.height * scale);
          setLoaded(true); setBoxes([]);
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    }} /></Field>
    <p className="notice notice-warn">{t("maskHelp")}</p>
    <canvas ref={canvas} className="masker" hidden={!loaded}
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); const [x, y] = at(event); setDrawing([x, y, 0, 0]); }}
      onPointerMove={event => { if (!drawing) return; const [x, y] = at(event); setDrawing([drawing[0]!, drawing[1]!, x - drawing[0]!, y - drawing[1]!]); }}
      onPointerUp={() => { if (drawing && Math.abs(drawing[2]!) > 4) setBoxes([...boxes, drawing]); setDrawing(undefined); }} />
    {boxes.length > 0 && <Button kind="quiet" onClick={() => setBoxes(boxes.slice(0, -1))}>{t("undo")}</Button>}
  </div>;
}

export function RecordsTab({ kase }: { kase: Case }) {
  const { t, lang } = useText();
  const { view, write } = useView(kase);
  const { save, busy } = useSave();
  const [image, setImage] = useState<{ base64: string; mime: string } | null>(null);
  const [masked, setMasked] = useState(false);
  const [read, setRead] = useState<{ provider: string; text: string; sha256: string }>();
  const [docType, setDocType] = useState("RATION_CARD");
  if (!view.data) return <State loading={view.loading} error={view.error} />;
  return <div className="stack">
    {is("OPERATOR", "REVIEWER") && <Card title={t("scanTitle")}><div className="stack">
      <Field label="docType"><Select options={["RATION_CARD", "DEATH_CERT", "RTC_PAHANI", "AKARBAND", "ENCUMBRANCE_CERT", "VAMSHAVRUKSHA", "ESWATHU_FORM9_11B", "MASKED_ID", "OTHER"]} value={docType} onChange={setDocType} /></Field>
      <Masker onReady={next => { setImage(next); setRead(undefined); }} />
      <label className="check"><input type="checkbox" checked={masked} onChange={event => setMasked(event.target.checked)} /><span>{t("maskedConfirm")}</span></label>
      <Button disabled={!image || !masked || busy} onClick={async () => setRead(await save<{ provider: string; text: string; sha256: string }>(kase.base + "/documents/ocr", image))}>{t("readText")}</Button>
      {read && <>
        {read.text ? <pre className="ocr">{read.text}</pre> : <p className="notice">{t("noOcr")}</p>}
        <Form busy={kase.busy} submit="saveRecord" onSubmit={values => write("/documents", { docType, sha256: read.sha256, aadhaarMaskingConfirmed: true, ocrProvider: read.provider,
          fields: { ...(values.membersOnDocument ? { membersOnDocument: Number(values.membersOnDocument) } : {}), ...(values.unlistedMembers ? { unlistedMembers: Number(values.unlistedMembers) } : {}),
            ...(values.kharabBGuntas ? { kharabBGuntas: Number(values.kharabBGuntas) } : {}), ...(values.col10 ? { col10: values.col10 } : {}),
            ...flagsOf(["col11Liability", "col11CourtStay", "col12Mismatch"], values) } })}>
          {(["RATION_CARD", "VAMSHAVRUKSHA", "DEATH_CERT"].includes(docType)) && <><Field label="membersOnDocument"><input name="membersOnDocument" type="number" min={0} /></Field>
            <Field label="unlistedMembers"><input name="unlistedMembers" type="number" min={0} /></Field></>}
          {["RTC_PAHANI", "AKARBAND", "ENCUMBRANCE_CERT"].includes(docType) && <><Field label="kharabBGuntas"><input name="kharabBGuntas" type="number" min={0} /></Field>
            <Field label="col10"><Select name="col10" options={["NONE", "PTCL_GRANT", "DARKHAST"]} /></Field>
            <Check name="col11Liability" label="col11Liability" /><Check name="col11CourtStay" label="col11CourtStay" /><Check name="col12Mismatch" label="col12Mismatch" /></>}
        </Form>
      </>}
    </div></Card>}
    <Card title={t("differences")}>
      {view.data.documents.length ? view.data.documents.map((doc: any) => <div key={doc.id} className="finding">
        <div className="row between"><strong>{t(doc.docType)}</strong><code>{doc.sha256Hash.slice(0, 16)}</code></div>
        {doc.discrepancyFlags.length ? doc.discrepancyFlags.map((flag: any) => <p key={flag.code} className={"notice notice-" + (flag.severity === "BLOCKER" ? "bad" : "warn")}>{lang === "en" ? flag.summaryEn : flag.summaryKn}</p>) : <p className="muted">{t("noDifferences")}</p>}
      </div>) : <Empty />}
    </Card>
  </div>;
}

function Qr({ value, size = 132 }: { value: string; size?: number }) {
  const [url, setUrl] = useState("");
  useEffect(() => { void QRCode.toDataURL(value, { margin: 1, width: size * 2 }).then(setUrl); }, [value, size]);
  return url ? <img className="qr" src={url} width={size} height={size} alt={value} /> : null;
}

export function MoneyTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const money = useLoad<View>(kase.base + "/money");
  // While a test QR is waiting to be scanned, look again every few seconds.
  const waiting = money.data?.payments.some((row: any) => row.status === "PENDING" && row.testPayUrl);
  useEffect(() => { if (!waiting) return; const timer = setInterval(money.reload, 3000); return () => clearInterval(timer); }, [waiting, money.reload]);
  const write = async (path: string, body: unknown = {}) => { const done = await kase.write(path, body); money.reload(); return done; };
  if (!money.data) return <State loading={money.loading} error={money.error} />;
  return <div className="stack">
    <p className="notice">{t("feeNever")}</p>
    <div className="tiles"><Figure label="fundBalance" value={"₹" + money.data.neutralFundBalanceInr} big /></div>
    <Card title={t("feeTitle")}>
      {is("OPERATOR", "REVIEWER") && <Form busy={kase.busy} submit="makeQr" onSubmit={values => write("/payments/upi-intent", { tier: values.tier, stage: values.stage })}>
        <Field label="tier"><Select name="tier" options={["TIER_2_BANK_999", "TIER_3_B2G_120"]} /></Field>
        <Field label="stageField"><Select name="stage" options={["RETAINER", "DELIVERY_BALANCE"]} /></Field>
      </Form>}
      <div className="grid">{money.data.payments.map((row: any) => <div key={row.id} className="person">
        <div className="row between"><strong>{rupees(row.amountInr)} · {t(row.stage)}</strong><Badge tone={row.status === "VERIFIED" ? "ok" : "warn"}>{t(row.status)}</Badge></div>
        {row.status === "TEST_PAID" && <p className="notice notice-ok" role="status">✓ {t("testDone")} {row.testReference}</p>}
        {row.status === "PENDING" && row.testPayUrl && <><p className="notice notice-warn">{t("testMode")}</p><Qr value={new URL(row.testPayUrl, location.origin).href} /><a href={new URL(row.testPayUrl, location.origin).href} target="_blank" rel="noreferrer">{t("testOpen")} ↗</a></>}
        {row.status === "PENDING" && row.upiDeepLink && <><Qr value={row.upiDeepLink} /><a href={row.upiDeepLink}>UPI ↗</a>
          {row.utrReference && <code>{row.utrReference}</code>}
          <Form busy={kase.busy} submit={row.reportedBy ? "confirmUtr" : "reportUtr"} onSubmit={values => write("/payments/confirm", { txId: row.id, utr: values.utr })}>
            <Field label="utr"><input name="utr" pattern="[A-Za-z0-9]{8,40}" required /></Field></Form></>}
      </div>)}</div>
      {money.data.retainerRequired && is("SAFETY_LEAD") && <Button kind="quiet" onClick={() => void write("/payments/neutral-override")}>{t("override")}</Button>}
    </Card>
    <Card title={t("payouts")} actions={is("OPERATOR") && <Button kind="danger" disabled={kase.busy} onClick={() => void write("/fraud-flag")}>{t("flagFraud")}</Button>}>
      {money.data.payouts.length ? money.data.payouts.map((row: any) => <div key={row.id} className="row between">
        <span>{t("base")} {rupees(row.baseVerificationStipendInr)} · {t("bonus")} {rupees(row.qualityBonusInr)} · {t("reward")} {rupees(row.whistleblowerRewardInr)}</span>
        <Badge tone={row.auditStatus === "CLEARED" ? "ok" : "warn"}>{t(row.auditStatus)}</Badge>
        {is("CENTRAL_REVIEWER") && row.auditStatus !== "CLEARED" && <span className="row">
          <Button onClick={() => void write("/payouts/" + row.id + "/audit", { outcome: "CLEARED" })}>{t("clearPay")}</Button>
          <Button kind="danger" onClick={() => void write("/payouts/" + row.id + "/audit", { outcome: "FROZEN_FRAUD_INVESTIGATION" })}>{t("investigate")}</Button></span>}
      </div>) : <Empty />}
    </Card>
  </div>;
}

/** A printable page built from the sealed payload, with the certificate annex and the QR that checks it. */
function Sheet({ sealed, close }: { sealed: any; close: () => void }) {
  const { t, explain, lang } = useText();
  const { payload, hash, certificate } = sealed;
  const link = location.origin + "/#/public/verify/" + hash;
  return createPortal(<div className="sheet" role="dialog" aria-label={t(payload.type)}>
    <div className="row noprint"><Button onClick={() => print()}>{t("print")}</Button><Button kind="quiet" onClick={close}>{t("closeSheet")}</Button></div>
    <p className="banner">{t("PRIVATE_BANNER")}</p>
    {["BANK_COLLATERAL", "DLSA_APPEAL", "ADVOCATE_EXCEPTION"].includes(payload.type) && <p className="banner">{t("ADVOCATE_DRAFT")}</p>}
    <header className="row between"><div><h1>LiRA · {t(payload.type)}</h1><p>{t("caseCode")}: {payload.caseCode} · {t(payload.readiness)}</p></div>
      <figure><Qr value={link} /><figcaption>{t("scanVerify")}</figcaption></figure></header>
    {payload.type === "POSTAL" && <><p lang="kn">{"ಕುಟುಂಬದ ಜಮೀನು ದಾಖಲೆಯ ವಿಚಾರಣೆ ನಿಮಗೆ ಸಂಬಂಧಿಸಿದೆ. ಇದು ಮಾಹಿತಿ ಮಾತ್ರ, ಕಾನೂನು ನೋಟಿಸ್ ಅಲ್ಲ. ಡೆಸ್ಕ್ ಸಂಪರ್ಕಿಸಿ. ಡಿಎಲ್‌ಎಸ್‌ಎಯಿಂದ ಉಚಿತ ಕಾನೂನು ನೆರವು ಲಭ್ಯ."}</p>
      <p lang="en">A family land record inquiry concerns you. This is information only, not a legal notice. Please contact the desk. Free legal aid is available from DLSA.</p><p>{t("receiptNo")}: ____________________</p></>}
    {payload.type !== "POSTAL" && <>
      <h2>{t("heirRows")}</h2><table><tbody>{payload.heirs.map((heir: any) => <tr key={heir.token}><td>{heir.token}</td><td>{t(heir.status)}</td><td>{heir.assurance && t(heir.assurance)}</td></tr>)}</tbody></table>
      {payload.reasons.length > 0 && <><h2>{t("openReasons")}</h2><ul>{payload.reasons.map((reason: string) => <li key={reason}>{explain(reason)}</li>)}</ul></>}
      {payload.exceptions?.length > 0 && <><h2>{t("defectsTitle")}</h2><ul>{payload.exceptions.map((fault: any) => <li key={fault.code}>{t(fault.code)}</li>)}</ul></>}
      {payload.checklist && <><h2>{t("filingTitle")}</h2><Ticks rows={[...payload.checklist.papers, ...payload.checklist.office]} /></>}
      {payload.documents?.length > 0 && <><h2>{t("differences")}</h2><ul>{payload.documents.flatMap((doc: any) => doc.discrepancyFlags.map((flag: any) => <li key={doc.id + flag.code}>{t(doc.docType)}: {lang === "en" ? flag.summaryEn : flag.summaryKn}</li>))}</ul></>}
      {payload.land && <><h2>{t("reconcile")}</h2><p>{t("legalGrossAcres")}: {payload.land.legalGrossAcres} · {t("effectiveProductiveAcres")}: {payload.land.effectiveProductiveAcres} · {t("extentMismatch")}: {(payload.land.extentMismatchPct * 100).toFixed(1)}%</p></>}
      {payload.price && <><h2>{t("readinessPrice")}</h2>{payload.price.hardBlock ? <p><strong>{t("hardBlocked")}</strong></p> : <>
        <p>{t("distress")}: {rupees(payload.price.distressLowInr)} · {t("realizable")}: {rupees(payload.price.realizableMidInr)} · {t("adjusted")}: {rupees(payload.price.adjustedHighInr)} · {t("safeLoan")}: {rupees(payload.price.safeLoanCeilingInr)} · {t("confidence")}: {payload.price.confidenceScore}</p>
        <ul>{Object.entries(payload.price.haircuts).map(([name, part]) => <li key={name}>{t(name)} −{Math.round(Number(part) * 100)}%</li>)}</ul></>}
        <p>{payload.price.lenderVerdict}</p><p>{t("guidanceSource")}: {payload.guidanceSource}</p></>}
      {payload.mediation && <><h2>{t("gatesTitle")}</h2><p>{t(payload.mediation.eligible ? "mediationOk" : "mediationNo")} {payload.mediation.reasons.map((code: string) => t(code)).join(", ")}</p>
        {payload.postMutation.map((row: any) => <p key={row.id}>{row.officialMrNumber} · {row.officialCertDatePrinted} · {t("omitted")}: {row.omittedHeirTokens.join(", ") || "—"}</p>)}<p>{t("appealWindow")}</p></>}
      {payload.outreach.length > 0 && <><h2>{t("outreachLog")}</h2><table><tbody>{payload.outreach.map((row: any, index: number) => <tr key={index}><td>{row.token}</td><td>{t(row.channel)}</td><td>{t(row.outcome)}</td><td>{row.at.slice(0, 16).replace("T", " ")}</td></tr>)}</tbody></table></>}
    </>}
    <h2>{t("bsaTitle")}</h2>
    {[certificate.partA, certificate.partB].map(part => <table key={part.heading} className="cert"><caption>{part.heading}</caption><tbody>
      <tr><th>{t("sealHash")}</th><td><code>{part.hash}</code></td></tr><tr><th>{t("timeIst")}</th><td>{part.sealedAtIST}</td></tr><tr><th>{t("sourceDevice")}</th><td>{part.source}</td></tr>
      <tr><th>{t("deviceId")}</th><td /></tr><tr><th>{t("place")}</th><td /></tr><tr><th>{t("signature")}</th><td /></tr></tbody></table>)}
    <ul>{payload.limits?.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>
    <p><strong>{payload.disclaimer}</strong></p>
  </div>, document.body);
}

export function DossiersTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const { view, write } = useView(kase);
  const { save, busy } = useSave();
  const safety = useLoad<{ items: { id: string; personId: string; at: string }[] }>(is("SAFETY_LEAD", "CENTRAL_REVIEWER") ? kase.base + "/safety-alerts" : null);
  const [sheet, setSheet] = useState<unknown>();
  const [named, setNamed] = useState<string[]>([]);
  if (!view.data) return <State loading={view.loading} error={view.error} />;
  return <div className="stack">
    <Card title={t("dossierTitle")}><div className="row">{(["VAO_POUTHI", "BANK_COLLATERAL", "ADVOCATE_EXCEPTION", "DLSA_APPEAL", "POSTAL"] as const).map(type =>
      <Button key={type} kind={type === "POSTAL" ? "quiet" : undefined} disabled={busy || is("ADMIN", "DLSA_PARTNER")} onClick={async () => {
        const made = await save<{ sealed: unknown }>(kase.base + "/dossiers/" + type.toLowerCase().replaceAll("_", "-"), {});
        if (made) { setSheet(made.sealed); celebrate(innerWidth / 2, innerHeight / 3, 30); }
      }}>{t(type)}</Button>)}</div></Card>
    <InheritanceApplication kase={kase} data={view.data} />
    <ObjectionLetter village={view.data.parcel?.village} survey={view.data.parcel ? view.data.parcel.surveyNumber + "/" + view.data.parcel.hissaNumber : ""} />
    {!is("ADMIN", "DLSA_PARTNER", "SAFETY_LEAD") && <GuestLinks kase={kase} />}
    {sheet ? <Sheet sealed={sheet} close={() => setSheet(undefined)} /> : null}
    <Card title={t("outcomeTitle")}>
      {view.data.postMutation.map((row: any) => <div key={row.id} className={"notice notice-" + (row.omittedHeirTokens.length ? "bad" : "ok")}>
        <strong>{row.officialMrNumber}</strong> · {row.officialCertDatePrinted} · {row.omittedHeirTokens.length ? t("omitted") + ": " + row.omittedHeirTokens.join(", ") + ". " + t("appealWindow") : t("allMatch")}</div>)}
      {is("REVIEWER") && <Form busy={kase.busy} submit="compare" onSubmit={values => write("/official-outcome", { mrNumber: values.mrNumber, officialDatePrinted: values.officialDatePrinted, officialHeirTokens: named })}>
        <Field label="mrNumber"><input name="mrNumber" maxLength={40} required /></Field><Field label="officialDatePrinted"><input name="officialDatePrinted" maxLength={40} required /></Field>
        <fieldset><legend>{t("onRecord")}</legend>{kase.people.map((person: Person) => <label key={person.id} className="check"><input type="checkbox" checked={named.includes(person.displayToken)}
          onChange={event => setNamed(event.target.checked ? [...named, person.displayToken] : named.filter(token => token !== person.displayToken))} /><span>{person.displayToken}</span></label>)}</fieldset>
      </Form>}
    </Card>
    <Card title={t("flowTitle")}>{view.data.superflow ? <Badge tone={view.data.superflow.decision === "APPROVED" ? "ok" : "bad"}>{t(view.data.superflow.decision === "REJECTED" ? "REJECTED_FLOW" : view.data.superflow.decision)}</Badge> : <p className="muted">{t("flowNone")}</p>}</Card>
    <Holds kase={kase} data={view.data} write={write} />
    {safety.data && safety.data.items.length > 0 && <Card title={t("safetyTitle")} tone="bad">{safety.data.items.map(row => <p key={row.id}>{kase.tokens[row.personId]} · {row.at.slice(0, 16).replace("T", " ")}</p>)}</Card>}
  </div>;
}

/** Any agent answer, shown field by field in the reader's language. */
export function AgentAnswer({ value }: { value: unknown }) {
  const { t, lang } = useText();
  if (value === null || value === undefined || value === "") return null;
  if (Array.isArray(value)) return value.length ? <ul>{value.map((item, index) => <li key={index}><AgentAnswer value={item} /></li>)}</ul> : null;
  if (typeof value !== "object") return <span>{typeof value === "boolean" ? (value ? "✓" : "—") : t(String(value))}</span>;
  const rows = Object.entries(value as Record<string, unknown>).filter(([key]) => !key.endsWith(lang === "en" ? "Kn" : "En"));
  return <div className="answer">{rows.map(([key, item]) => <div key={key}><small>{key.replace(/(En|Kn)$/, "").replace(/([A-Z])/g, " $1").toLowerCase()}</small><AgentAnswer value={item} /></div>)}</div>;
}

export function MoreAgents({ kase, reload }: { kase: Case; reload: () => void }) {
  const { t } = useText();
  const ask = async (agent: string, transcript?: unknown) => { const done = await kase.write("/agents", { agent, ...(transcript ? { transcript } : {}) }); reload(); return done; };
  const agents = [["case_planner", ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]], ["doc_crosschecker", ["OPERATOR", "REVIEWER"]], ["gap_audit", ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]], ["bank_objector", ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]],
    ["price_narrator", ["OPERATOR", "REVIEWER"]], ["resolution_guide", ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]]] as const;
  return <Card title={t("moreAgents")}>
    <div className="row">{agents.filter(([, roles]) => is(...roles)).map(([agent]) => <Button key={agent} kind="quiet" disabled={kase.busy} onClick={() => void ask(agent)}><Icon name="assist" />{t("agent_" + agent)}</Button>)}</div>
    {is("CENTRAL_REVIEWER") && <Form busy={kase.busy} submit="triage" onSubmit={values => ask("voice_triage", { heirToken: values.heirToken, language: values.language, sttTranscript: values.sttTranscript })}>
      <Field label="heirToken"><Select name="heirToken" options={kase.people.map(person => person.displayToken)} label={value => value} /></Field>
      <Field label="preferredLanguage"><Select name="language" options={["kn", "en", "ta", "te", "mr"]} label={value => value} /></Field>
      <Field label="transcript" wide><textarea name="sttTranscript" maxLength={1500} required /></Field>
    </Form>}
  </Card>;
}

// ---------- Public pages: no sign-in ----------
export function WatchPage() {
  const { t } = useText();
  const { save, busy } = useSave();
  const [done, setDone] = useState(false);
  return <div className="stack"><h1>{t("pubWatch")}</h1><p>{t("watchIntro")}</p>
    {done ? <p className="notice notice-ok" role="status">{t("watching")}</p> : <Card><Form busy={busy} submit="startWatch" onSubmit={async values => {
      const made = await save("/v1/public/watchlist", { org: org().split("/").at(-1), district: values.district, taluk: values.taluk, hobli: values.hobli, village: values.village,
        surveyNumber: values.surveyNumber, hissaNumber: values.hissaNumber, phone: values.phone, preferredLanguage: values.preferredLanguage, relationshipClaimed: values.relationshipClaimed, consent: true });
      if (made) { setDone(true); celebrate(innerWidth / 2, innerHeight / 2); }
      return made;
    }}>
      {["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"].map(name => <Field key={name} label={name}><input name={name} maxLength={60} required /></Field>)}
      <Field label="phone"><input name="phone" inputMode="tel" maxLength={16} required /></Field>
      <Field label="preferredLanguage"><Select name="preferredLanguage" options={["kn", "en", "ta", "te", "mr"]} label={value => ({ kn: "ಕನ್ನಡ", en: "English", ta: "தமிழ்", te: "తెలుగు", mr: "मराठी" })[value]!} /></Field>
      <Field label="relationshipClaimed"><Select name="relationshipClaimed" options={["DAUGHTER", "SON", "SPOUSE", "MOTHER", "GRANDCHILD", "OTHER"]} label={value => t(value === "SPOUSE" ? "SPOUSE_REL" : value)} /></Field>
      <div className="field-wide"><Check name="consent" label="watchConsent" required /></div>
    </Form></Card>}
  </div>;
}

export function VerifyPage() {
  const { t } = useText();
  const [hash, setHash] = useState(location.hash.split("/")[3] ?? "");
  const [found, setFound] = useState<View>();
  const [missing, setMissing] = useState(false);
  const look = async (code: string) => {
    setFound(undefined); setMissing(false);
    try { setFound(await request<View>("/v1/public/verify/" + encodeURIComponent(code))); }
    catch { setMissing(true); }
  };
  useEffect(() => { if (hash) void look(hash); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- a scanned link checks once.
  return <div className="stack"><h1>{t("pubVerify")}</h1>
    <Card><Form submit="checkSeal" onSubmit={values => { setHash(values.code!); void look(values.code!); }}><Field label="sealCode" wide><input name="code" pattern="[a-f0-9]{64}" defaultValue={hash} required /></Field></Form></Card>
    {missing && <p className="notice notice-bad" role="alert">{t("NOT_FOUND_SEAL")}</p>}
    {found && <Card tone={found.liveStatus === "NO_OBJECTION_SINCE" ? "ok" : "bad"} title={t("VERIFIED_SEAL")}>
      <p role="status" style={{ fontSize: "1.5rem", margin: 0 }}><strong>{t(found.liveStatus === "NO_OBJECTION_SINCE" ? "RELY_YES" : "RELY_NO")}</strong></p>
      <p className="muted">{t("caseCode")}: {found.caseCode}</p>
      <div className="tiles"><Figure label="confirmedCount" value={found.heirCountConfirmed + " / " + found.heirCountTotal} />
        <Figure label="disputedCount" value={String(found.heirCountDisputed)} /><Figure label="NOT_YET_CONFIRMED" value={String(Math.max(0, found.heirCountTotal - found.heirCountConfirmed - found.heirCountDisputed))} /></div>
      <p><Badge tone={found.readinessStatus === "COMPLETE" ? "ok" : "bad"}>{t(found.readinessStatus)}</Badge> · {t(found.dossierType)} · {found.sealedAtIST}</p>
      {found.liveStatus && <p className={found.liveStatus === "NO_OBJECTION_SINCE" ? "notice" : "notice notice-bad"} role="status"><strong>{t("today")}:</strong> {t(found.liveStatus)}</p>}
      {found.hasCoercionShieldActive && <p className="notice notice-warn">{t("shield")}</p>}
      {found.valuationHardBlocked && <p className="notice notice-bad">{t("hardBlocked")}</p>}
      <p className="muted">{t("relyLimit")}</p>
      <p><strong>{found.disclaimer}</strong></p>
    </Card>}
  </div>;
}
