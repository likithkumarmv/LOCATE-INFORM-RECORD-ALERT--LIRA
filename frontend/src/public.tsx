import { useState, type ReactNode } from "react";
import { org } from "./api";
import { session } from "./api";
import { Brand, Icon } from "./art";
import { VerifyPage, WatchPage } from "./upgrade";
import { MyLandPage } from "./myland";
import { GuestPage } from "./guest";
import { LearnPage } from "./learn";
import { RealCasesPage } from "./realcases";
import { Badge, Card, Empty, Field, Form, Select, State, day, useLoad, useText } from "./ui";

interface Place { name: string; walkIn: string; hours: string }

/** No sign-in (frontend requirements section 7). Nothing here asks who the reader is. */
export function Public({ page, language }: { page: string; language: ReactNode }) {
  const { t } = useText();
  const groups: [string, string[]][] = [["grpForFamilies", ["myland", "learn", "watch", "help"]], ["grpProof", ["cases", "verify", "check", "law", "index", "log", "privacy"]]];
  const label = (name: string) => t("pub" + name[0]!.toUpperCase() + name.slice(1));
  return <div className="main">
    <header className="top" style={{ justifyContent: "space-between" }}>
      <Brand />
      <div className="row">{language}<a className="btn btn-quiet" href="#/demo">{t("fullDemo")}</a><a className="btn" href={session ? "#/" : "#/signin"}>{t(session ? "backDesk" : "staffSignIn")}<Icon name="arrow" /></a></div>
    </header>
    <main className="content" id="content">
      <nav className="flowbar">{groups.map(([group, names]) => <div key={group} className="flowstep"><small>{t(group)}</small><div className="pills">{names.map(name => <a key={name} href={"#/public/" + name} aria-current={page === name ? "page" : undefined}>{label(name)}</a>)}</div></div>)}</nav>
      {page === "cases" ? <RealCasesPage /> : page === "learn" ? <LearnPage /> : page === "guest" ? <GuestPage /> : page === "myland" ? <MyLandPage /> : page === "watch" ? <WatchPage /> : page === "verify" ? <VerifyPage /> : page === "index" ? <Index /> : page === "check" ? <CheckMessage /> : page === "log" ? <Log /> : page === "law" ? <Law /> : page === "privacy" ? <Privacy /> : <Help />}
    </main>
    <footer className="foot">{t("footer")}</footer>
  </div>;
}

function Help() {
  const { t, lang } = useText();
  const help = useLoad<{ primary: Place; alternate: Place; checkedOn: string }>("/v1/public/help/ka-demo?locale=" + lang);
  return <div className="stack">
    <h1>{t("pubHelp")}</h1><p>{t("whatIs")}</p><p className="notice">{t("positionLine")}</p>
    <p className="notice notice-warn"><strong>{t("neverAsk")}</strong></p>
    <p className="notice">{t("legalAid")}</p>
    <h2>{t("walkIn")}</h2>
    <State loading={help.loading} error={help.error} />
    {help.data && <div className="grid">{([["walkIn", help.data.primary], ["alternate", help.data.alternate]] as const).map(([key, place]) =>
      <Card key={key} title={place.name}><p>{place.walkIn}</p><p className="muted">{place.hours}</p></Card>)}</div>}
  </div>;
}

function Index() {
  const { t } = useText();
  const [query, setQuery] = useState("");
  const list = useLoad<{ items: { deceasedName: string; village: string; noticeDate: string }[] }>(query ? "/v1/public/index?" + query : null);
  return <div className="stack"><h1>{t("pubIndex")}</h1>
    <Card><Form submit="searchIndex" onSubmit={values => { setQuery(new URLSearchParams(values).toString()); }}>
      <Field label="village"><select name="village"><option value="ka-demo">{t("pilotVillage")}</option></select></Field><Field label="deceasedName"><input name="q" maxLength={60} /></Field>
    </Form></Card>
    {query && <State loading={list.loading} error={list.error} />}
    {list.data && !list.data.items.length && <Empty />}
    {list.data?.items.map((row, index) => <Card key={index} title={row.deceasedName}><p>{row.village} · {t("noticeDate")}: {row.noticeDate}</p></Card>)}
  </div>;
}

function CheckMessage() {
  const { t } = useText();
  return <div className="stack"><h1>{t("pubCheck")}</h1>
    <ol className="stack">{["check1", "check2", "check3"].map(key => <li key={key}>{t(key)}</li>)}</ol>
    <p className="notice notice-warn">{t("neverAsk")}</p>
  </div>;
}

function Log() {
  const { t } = useText();
  const [size, setSize] = useState("");
  const head = useLoad<{ size: number; rootHash: string; at: string }>(size ? "/v1/public/verify-head/" + size + "?org=" + org().split("/").at(-1) : null);
  return <div className="stack"><h1>{t("pubLog")}</h1><p>{t("logNote")}</p>
    <Card><Form submit="show" onSubmit={values => { setSize(values.size!); }}><Field label="logSize"><input name="size" type="number" min={1} required /></Field></Form></Card>
    {size && <State loading={head.loading} error={head.error} />}
    {head.data && <Card title={t("logSize") + " " + head.data.size}><p>{t("signedAt")}: {day(head.data.at)}</p><p>{t("rootHash")}: <code>{head.data.rootHash}</code></p></Card>}
  </div>;
}

interface LawItem { id: string; title: string; jurisdiction: string; sections: string[]; sourceUrl: string; use: string; check: string }
function Law() {
  const { t } = useText();
  const places = useLoad<{ jurisdictions: { code: string; name: string }[] }>("/v1/public/jurisdictions");
  const [code, setCode] = useState("KA");
  const [goal, setGoal] = useState("inherit");
  const law = useLoad<{ items: LawItem[] }>("/v1/public/land-law/" + code + "?goal=" + goal);
  const names = Object.fromEntries((places.data?.jurisdictions ?? []).map(row => [row.code, row.name]));
  return <div className="stack"><h1>{t("pubLaw")}</h1><p className="notice">{t("lawNote")}</p>
    <div className="form">
      <Field label="stateName"><Select value={code} onChange={setCode} options={Object.keys(names).length ? Object.keys(names) : ["KA"]} label={value => names[value] ?? value} /></Field>
      <Field label="goal"><Select value={goal} onChange={setGoal} options={["inherit", "sell", "borrow"]} /></Field>
    </div>
    <State loading={law.loading} error={law.error} />
    <div className="grid">{law.data?.items.map(item => <Card key={item.id} title={item.title} actions={<Badge>{item.jurisdiction}</Badge>}>
      <p>{item.use}</p><p className="muted">{item.check}</p><p className="muted">{item.sections.join(", ")}</p>
      <a href={item.sourceUrl} target="_blank" rel="noreferrer">{t("source_")} ↗</a>
    </Card>)}</div>
  </div>;
}

function Privacy() {
  const { t } = useText();
  return <div className="stack"><h1>{t("pubPrivacy")}</h1>{["privacy1", "privacy2", "privacy3", "privacy4", "privacy5"].map(key => <p key={key}>{t(key)}</p>)}</div>;
}
