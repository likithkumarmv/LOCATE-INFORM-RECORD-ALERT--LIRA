/** A family member's own page: a code by phone, then their file in plain words, read aloud if they wish. */
import { useState } from "react";
import { ApiError, org, request } from "./api";
import { Icon } from "./art";
import { DidYouUnderstand } from "./feedback";
import { ObjectionLetter } from "./papers";
import { speak } from "./speak";
import { Badge, Card, Field, Form, toneFor, useText } from "./ui";

interface File {
  caseId: string; yourCode: string; village?: string; surveyNumber?: string; yourStatus?: string; yourAnswers?: { itemCode: string; value: string }[];
  toBeTold: number; told: number; record?: { acres?: number; correctionNeeded?: boolean; sketchNeeded?: boolean; deadName: boolean; boundaryDispute: boolean; officeOrder: boolean; bankReply?: string }; open: string[]; complete: boolean; frozen: boolean;
}

export function MyLandPage() {
  const { t, lang } = useText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Nothing is being "saved" here, so failures are shown on the page and success says nothing extra.
  const save = async <T,>(path: string, body: unknown): Promise<T | undefined> => {
    setBusy(true); setError("");
    try { return await request<T>(path, { body }); }
    catch (failed) { setError((failed as ApiError).code); return undefined; }
    finally { setBusy(false); }
  };
  const [phone, setPhone] = useState("");
  const [asked, setAsked] = useState<{ practiceCode?: string }>();
  const [found, setFound] = useState<{ token: string; files: File[] }>();
  const [raised, setRaised] = useState("");
  const id = () => org().split("/").at(-1);
  const plain = (file: File) => { const r = file.record; if (!r) return []; return [
    ...(r.acres === undefined ? [t("recNotRead")] : [t("recExtent") + " " + r.acres + " " + t("acresWord") + ".", t(r.correctionNeeded ? "recMismatch" : "recAgrees")]),
    ...(r.deadName ? [t("recDeadName")] : []), ...(r.sketchNeeded ? [t("recSketch")] : []), ...(r.boundaryDispute ? [t("recBoundary")] : []),
    t(r.officeOrder ? "recOrdered" : "recNotOrdered"), ...(r.bankReply ? [t(r.bankReply)] : []), t("recWhoDecides"),
  ]; };
  const words = (file: File) => [
    t("youAre") + " " + file.yourCode + ".",
    file.village ? t("village") + " " + file.village + ", " + t("surveyNumber") + " " + file.surveyNumber + "." : "",
    file.told + " / " + file.toBeTold + " " + t("toldCount") + ".",
    t(file.frozen ? "fileFrozen" : file.complete ? "fileDone" : "fileOpen"),
    ...plain(file),
    t("legalAid"),
  ].filter(Boolean);
  // The real voice reads the fixed sentences about the record; the device voice reads everything if that is not available.
  const sayFile = (file: File) => { const r = file.record; const keys = r ? [...(r.acres === undefined ? ["recNotRead"] : [r.correctionNeeded ? "recMismatch" : "recAgrees"]), ...(r.deadName ? ["recDeadName"] : []),
    ...(r.sketchNeeded ? ["recSketch"] : []), ...(r.boundaryDispute ? ["recBoundary"] : []), r.officeOrder ? "recOrdered" : "recNotOrdered", "recWhoDecides", "costFree"] : [];
    void speak(lang, keys, words(file)); };
  const raise = async (file: File, concern: string) => {
    if (!confirm(t("raiseSure"))) return;
    if (await save("/v1/public/my-land/concern", { org: id(), token: found!.token, caseId: file.caseId, concern })) setRaised(file.caseId);
  };

  return <div className="stack"><h1>{t("pubMyland")}</h1><p>{t("myIntro")}</p>
    <p className="notice notice-warn">{t("codeSafety")}</p>
    {error && <p className="notice notice-bad" role="alert">{t(error)}</p>}
    {!found && <Card>
      <Form busy={busy} submit="sendCode" onSubmit={async values => { setPhone(values.phone!); const made = await save<{ practiceCode?: string }>("/v1/public/my-land/code", { org: id(), phone: values.phone }); if (made) setAsked(made); }}>
        <Field label="phone"><input name="phone" inputMode="tel" autoComplete="tel" maxLength={16} defaultValue={phone} required /></Field>
      </Form>
      {asked && <>
        <p className="notice" role="status">{t("codeSent")}{asked.practiceCode && <> {t("practiceCode")} <strong>{asked.practiceCode}</strong></>}</p>
        <Form busy={busy} submit="seeFile" onSubmit={async values => { const made = await save<{ token: string; files: File[] }>("/v1/public/my-land/open", { org: id(), phone, code: values.code }); if (made) setFound(made); return made; }}>
          <Field label="codeField"><input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></Field>
        </Form>
      </>}
    </Card>}
    {found && <button type="button" className="btn btn-quiet" onClick={() => { setFound(undefined); setPhone(""); setAsked(undefined); setRaised(""); }}>Hide my file on this device</button>}
    {found?.files.map(file => <Card key={file.caseId} title={t("youAre") + " " + file.yourCode} tone={file.complete ? "ok" : "warn"}
      actions={"speechSynthesis" in window && <button type="button" className="btn btn-quiet" onClick={() => sayFile(file)}>♪ {t("trySpeak")}</button>}>
      {file.village && <p>{t("village")}: <strong>{file.village}</strong> · {t("surveyNumber")}: <strong>{file.surveyNumber}</strong></p>}
      <p><Badge tone={toneFor(file.yourStatus)}>{t(file.yourStatus ?? "NOT_STARTED")}</Badge></p>
      <div className="tally"><b>{file.told}/{file.toBeTold}</b><span>{t("toldCount")}</span><i><em style={{ width: (file.toBeTold ? file.told / file.toBeTold * 100 : 0) + "%" }} /></i></div>
      <p><strong>{t(file.frozen ? "fileFrozen" : file.complete ? "fileDone" : "fileOpen")}</strong></p>
      {file.open.length > 0 && <><h3>{t("stillOpen")}</h3><ul>{file.open.map(code => <li key={code}>{t(code === "FROZEN" ? "FROZEN_REASON" : code)}</li>)}</ul></>}
      {file.yourAnswers && <><h3>{t("yourSaid")}</h3>{file.yourAnswers.map(answer => <p key={answer.itemCode}>{t(answer.itemCode)} <strong>{t(answer.value)}</strong></p>)}</>}
      <h3>{t("recTitle")}</h3><ul>{plain(file).map(line => <li key={line}>{line}</li>)}</ul>
      <h3>{t("raiseTitle")}</h3>
      {raised === file.caseId ? <p className="notice notice-ok" role="status">{t("raised")}</p>
        : <div className="row">{["MISSING", "WRONG", "OBJECT"].map(concern => <button key={concern} type="button" className={"btn " + (concern === "OBJECT" ? "btn-danger" : "btn-quiet")} disabled={busy} onClick={() => void raise(file, concern)}>{t("raise" + concern)}</button>)}</div>}
      <ObjectionLetter village={file.village} survey={file.surveyNumber} />
      <ul className="warns">{["myRights", "myDaughters", "myFormal", "myLender", "myNeverPay"].map(key => <li key={key}>{t(key)}</li>)}</ul>
      <p className="notice"><Icon name="partner" /> {t("legalAid")}</p>
    </Card>)}
    {found && <DidYouUnderstand page="myland" />}
  </div>;
}
