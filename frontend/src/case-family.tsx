import { useState } from "react";
import { session, type Person } from "./api";
import type { Case } from "./case";
import { Badge, Button, Card, Check, Empty, Field, Form, Select, useText } from "./ui";

const kins = ["CHILD", "SPOUSE", "PARENT", "SIBLING"] as const;
const sexes = ["F", "M", "OTHER", "UNKNOWN"] as const;
const aliveStates = ["ALIVE", "REPORTED_DECEASED", "DEATH_VERIFIED", "UNKNOWN"] as const;
const yesNo = ["YES", "NO", "UNKNOWN"] as const;

/** Step one: relations only. Tokens H1, H2… are assigned in order. */
function Intake({ kase }: { kase: Case }) {
  const { t } = useText();
  const [count, setCount] = useState(2);
  const [deceasedSex, setDeceasedSex] = useState("M");
  const tokens = Array.from({ length: count }, (_, index) => "H" + (index + 1));
  return <Card title={t("tabFamily")}>
    <p className="notice">{t("noNames")}</p>
    <form className="stack" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const people = tokens.map(token => {
        const get = (name: string) => String(data.get(token + name) ?? "");
        return { token, kin: get("kin"), sex: get("sex"), alive: get("alive"), language: get("language"), label: get("kin").toLowerCase(),
          ...(get("via") ? { via: get("via") } : {}), ...(get("guardian") ? { guardian: get("guardian") } : {}),
          isApplicant: data.get("applicant") === token, minor: data.has(token + "minor"), elderly: data.has(token + "elderly"), ownPhone: data.has(token + "ownPhone") };
      });
      void kase.write("/family/intake", { deceasedSex, people });
    }}>
      <Field label="deceasedSex"><Select options={sexes} value={deceasedSex} onChange={setDeceasedSex} /></Field>
      <div>{tokens.map((token, index) => <fieldset key={token}><legend>{token}</legend>
        <Field label="relation"><Select name={token + "kin"} options={kins} /></Field>
        <Field label="sex"><Select name={token + "sex"} options={sexes} /></Field>
        <Field label="alive"><Select name={token + "alive"} options={aliveStates} /></Field>
        <Field label="language"><Select name={token + "language"} options={["kn", "en", "ta", "te", "mr", "ur", "tcy", "kok", "lmn", "OTHER"]} /></Field>
        <Field label="through"><Select name={token + "via"} options={tokens.slice(0, index)} blank label={value => value} /></Field>
        <Field label="guardian"><Select name={token + "guardian"} options={tokens.slice(0, index)} blank label={value => value} /></Field>
        <label className="check"><input type="radio" name="applicant" value={token} defaultChecked={index === 0} style={{ width: "1.1rem", minHeight: 0 }} />{t("applicant")}</label>
        <Check name={token + "minor"} label="minor" /><Check name={token + "elderly"} label="elderly" /><Check name={token + "ownPhone"} label="ownPhone" defaultChecked />
      </fieldset>)}</div>
      <div className="row">
        <Button kind="quiet" onClick={() => setCount(value => Math.min(40, value + 1))}>+ {t("addPerson")}</Button>
        {count > 1 && <Button kind="quiet" onClick={() => setCount(value => value - 1)}>{t("removePerson")}</Button>}
        <button className="btn" disabled={kase.busy}>{t("saveFamily")}</button>
      </div>
    </form>
  </Card>;
}

function Tree({ people }: { people: Person[] }) {
  const { t } = useText();
  const branch = (parent?: string) => people.filter(person => person.relation.via === parent).map(person => <li key={person.id}>
    <span className="node"><strong>{person.displayToken}</strong> {t(person.relation.kin)} · {t(person.sexReported)}
      {person.isApplicant && <Badge tone="info">{t("applicant")}</Badge>}
      {person.alive !== "ALIVE" && <Badge tone="warn">{t(person.alive)}</Badge>}
      {person.minor && <Badge tone="warn">{t("minor")}</Badge>}
      {person.protected && <Badge tone="bad">{t("protected")}</Badge>}
      <Badge>{t(person.relation.claim)}</Badge></span>
    <div className="muted">{t("noDocument")}</div>
    {people.some(child => child.relation.via === person.id) && <ul>{branch(person.id)}</ul>}
  </li>);
  return <ul className="tree"><li><span className="node"><strong>D</strong> {t("deceased")}</span><ul>{branch(undefined)}</ul></li></ul>;
}

function Answers({ kase }: { kase: Case }) {
  const { t } = useText();
  const daughters = kase.people.filter(person => person.relation.kin === "CHILD" && person.sexReported === "F");
  const asks: [string, readonly string[]][] = [
    ["religion", ["HINDU", "BUDDHIST", "JAIN", "SIKH", "MUSLIM", "CHRISTIAN", "PARSI", "JEWISH", "OTHER", "UNKNOWN"]],
    ["acquisition", ["ANCESTRAL", "SELF_ACQUIRED", "INHERITED_FROM_PARENT", "INHERITED_FROM_HUSBAND", "UNKNOWN"]],
    ["priorPartition", ["NONE", "REGISTERED", "DECREED", "ORAL", "UNKNOWN"]],
    ["will", yesNo], ["remarriageOrAdoption", yesNo], ["muslimSchool", ["HANAFI", "SHAFII", "SHIA", "OTHER", "UNKNOWN"]],
  ];
  return <Card title={t("answers")}><Form busy={kase.busy} submit="saveAnswers" onSubmit={values => {
    const body: Record<string, unknown> = {};
    const answered: Record<string, Record<string, string>> = {};
    for (const [key, value] of Object.entries(values)) {
      const [name = "", id] = key.split("|");
      if (id) (answered[id] ??= {})[name] = value;
      else body[name] = value;
    }
    return kase.write("/family/answers", { ...body, ...(Object.keys(answered).length ? { daughters: answered } : {}) });
  }}>
    {asks.map(([name, options]) => <Field key={name} label={name}><Select name={name} options={options} blank /></Field>)}
    <Field label="deathDate"><input type="date" name="deathDate" /></Field>
    {daughters.flatMap(person => [["aliveOn20050909", "aliveOn2005"], ["marriedBefore19940730", "marriedBefore1994"]].map(([name, label]) =>
      <label key={person.id + name} className="field"><span>{person.displayToken}: {t(label!)}</span><Select name={name + "|" + person.id} options={yesNo} blank /></label>))}
  </Form></Card>;
}

/** Someone who was left out. They join the list, and the contact list has to be worked out again. */
function AddPerson({ kase }: { kase: Case }) {
  const { t } = useText();
  return <Card title={t("addMissing")}><p className="muted">{t("addMissingHint")}</p>
    <Form busy={kase.busy} submit="add" onSubmit={values => kase.write("/family/add", { kin: values.kin, sex: values.sex, alive: values.alive, language: values.language,
      ...(values.through ? { through: values.through } : {}), minor: "minor" in values, elderly: "elderly" in values, ownPhone: "ownPhone" in values })}>
      <Field label="relation"><Select name="kin" options={kins} /></Field><Field label="sex"><Select name="sex" options={sexes} /></Field>
      <Field label="alive"><Select name="alive" options={aliveStates} /></Field><Field label="language"><Select name="language" options={["kn", "en", "ta", "te", "mr", "ur", "tcy", "kok", "lmn", "OTHER"]} /></Field>
      <Field label="through"><Select name="through" options={kase.people.map(person => person.displayToken)} blank label={value => value} /></Field>
      <Check name="minor" label="minor" /><Check name="elderly" label="elderly" /><Check name="ownPhone" label="ownPhone" defaultChecked />
    </Form>
  </Card>;
}

export function FamilyTab({ kase }: { kase: Case }) {
  const { t, explain } = useText();
  const { people, rules, tokens, write, busy } = kase;
  const operator = session!.role === "OPERATOR";
  const decides = operator || session!.role === "CENTRAL_REVIEWER";
  const [who, setWho] = useState("");
  const chosen = who || people[0]?.id || "";
  if (!people.length) return operator ? <Intake kase={kase} /> : <Empty />;
  const closing = (id: string) => kase.approvals.find(row => row.kind === "CLOSE_FLAG" && row.target === id && row.state === "PENDING");
  return <div className="stack">
    <div className="grid">
      <Card title={t("diagram")}><Tree people={people} /></Card>
      <div className="stack">
        <Card title={t("contactList")} actions={operator && <Button disabled={busy} onClick={() => void write("/rules/run")}>{t("runRules")}</Button>}>
          {rules ? <>
            <p className="row">{rules.contactList.map(row => <Badge key={row.personId} tone="info">{row.token}</Badge>)}</p>
            {rules.routing.length > 0 && <div className="notice notice-warn"><strong>{t("routing")}</strong><ul>{rules.routing.map(code => <li key={code}>{explain(code)}</li>)}</ul></div>}
            {rules.openQuestions.length > 0 && <><h3>{t("questions")}</h3><ul>{rules.openQuestions.map(code => <li key={code}>{explain(code, tokens)}</li>)}</ul></>}
          </> : <Empty />}
        </Card>
        {rules && rules.flags.length > 0 && <Card title={t("flags")}>{rules.flags.map(flag => {
          const pending = closing(flag.id);
          return <div key={flag.id} className="row between">
            <span><Badge tone={flag.closed ? "ok" : "bad"}>{flag.closed ? t("closedFlag") : t("FLAG_OPEN")}</Badge> {explain(flag.kind)} {flag.persons.map(id => tokens[id] ?? id).join(", ")}</span>
            {!flag.closed && decides && (operator ? !pending : pending && !pending.mine) &&
              <Button kind="quiet" disabled={busy} onClick={() => void write("/flags/" + flag.id + "/close", { reason: "REVIEWED" })}>{t(operator ? "proposeClose" : "confirmClose")}</Button>}
          </div>;
        })}</Card>}
      </div>
    </div>
    {decides && <AddPerson kase={kase} />}
    {operator && <Answers kase={kase} />}
    {(operator || session!.role === "REVIEWER") && <div className="grid">
      <Card title={t("siblingTitle")}><p className="muted">{t("siblingHint")}</p>
        <Form busy={busy} submit="save" onSubmit={values => write("/persons/" + chosen + "/sibling-list", { unprimed: true, labels: (values.labels ?? "").split("\n").map(line => line.trim()).filter(Boolean) })}>
          <Field label="person"><Select options={people.map(person => person.id)} value={chosen} onChange={setWho} label={id => tokens[id]!} /></Field>
          <label className="field field-wide"><span>{t("siblingTitle")}</span><textarea name="labels" rows={3} required /></label>
        </Form>
      </Card>
      <Card title={t("deathClaim")}><p className="notice notice-warn">{t("deathWarning")}</p>
        <Form busy={busy} submit="save" onSubmit={values => write("/persons/" + chosen + "/death-claim",
          Object.fromEntries(["certificateVerified", "triedOwnNumber", "triedSpouse", "triedChildren"].map(name => [name, name in values])))}>
          <Field label="person"><Select options={people.map(person => person.id)} value={chosen} onChange={setWho} label={id => tokens[id]!} /></Field>
          <Check name="certificateVerified" label="certificateVerified" /><Check name="triedOwnNumber" label="triedOwnNumber" /><Check name="triedSpouse" label="triedSpouse" /><Check name="triedChildren" label="triedChildren" />
        </Form>
      </Card>
    </div>}
  </div>;
}
