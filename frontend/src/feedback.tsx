/** One question to the person reading: did you understand? Their answers are the only proof that counts. */
import { useState } from "react";
import { org, request } from "./api";
import { Button, Card, Select, useText } from "./ui";

export function DidYouUnderstand({ page }: { page: "learn" | "myland" }) {
  const { t } = useText();
  const [who, setWho] = useState("FAMILY");
  const [sent, setSent] = useState(false);
  const answer = async (understood: string) => { await request("/v1/public/feedback", { body: { org: org().split("/").at(-1), page, understood, who } }); setSent(true); };
  return <Card title={t("didUnderstand")}>{sent ? <p className="notice notice-ok" role="status">{t("thanksFeedback")}</p> : <>
    <p className="muted">{t("feedbackNote")}</p>
    <Select value={who} onChange={setWho} options={["FAMILY", "BANK_STAFF", "VILLAGE_ACCOUNTANT", "OTHER_REASON"]} />
    <div className="row"><Button onClick={() => void answer("YES")}>{t("understoodYes")}</Button><Button kind="quiet" onClick={() => void answer("PARTLY")}>{t("understoodPartly")}</Button><Button kind="quiet" onClick={() => void answer("NO")}>{t("understoodNo")}</Button></div>
  </>}</Card>;
}
