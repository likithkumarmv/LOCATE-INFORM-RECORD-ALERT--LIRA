import { useRef, useState } from "react";
import { ApiError, org, request, session, type Mutation, type Readiness } from "./api";
import { Button, Card, useText } from "./ui";

const examples = [
  { goal: "inherit", surveyNumber: "991201", tab: "overview", sources: ["rtc-deceased-holder-v1", "relationship-v1"] },
  { goal: "sell", surveyNumber: "991202", tab: "land", sources: ["rtc-clean-v1", "deed-v1", "sketch-v1"] },
  { goal: "borrow", surveyNumber: "991203", tab: "land", sources: ["rtc-clean-v1", "encumbrance-v1"] },
] as const;

async function prepareCase(example: typeof examples[number]) {
  const cases = org() + "/cases";
  const key = "live-showcase-v1-" + example.goal;
  const parcel = { district: "Demo district", taluk: "Demo taluk", hobli: "Demo hobli", village: "Showcase Fictional Village", surveyNumber: example.surveyNumber, hissaNumber: "1" };
  const made = await request<Mutation>(cases, { key, body: {
    goal: example.goal, locale: "en", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1", parcel,
    ...(example.goal === "borrow" ? { lenderCode: "DEMO-COOP", loanPurpose: "AGRICULTURE", loanAmountPaise: "30000000" } : {}),
  } });
  const path = cases + "/" + made.id;
  const save = async (route: string, body: object, suffix = route.slice(1).replaceAll("/", "-")) => {
    const { version } = await request<Readiness>(path + "/readiness");
    await request<Mutation>(path + route, { body, version, key: key + "-" + suffix });
  };

  if (example.goal === "inherit") {
    await save("/family/intake", { deceasedSex: "M", people: [{ token: "H1", kin: "CHILD", sex: "M", alive: "ALIVE",
      label: "child", minor: false, isApplicant: true, language: "en", ownPhone: true, elderly: false }] });
    await save("/family/answers", { religion: "HINDU" });
    await save("/rules/run", {});
  }
  for (const fixtureId of example.sources) await save("/sources/fixture", { fixtureId }, fixtureId);

  const rtcGross = { acres: 2, guntas: 16, annas: 0 };
  const akarbandGross = example.goal === "sell" ? { acres: 2, guntas: 5, annas: 10 } : rtcGross;
  await save("/spatial", { parcel, rtcGross, akarbandGross, kharabAGuntas: 0, kharabBGuntas: 0, hissaDemarcated: example.goal !== "sell",
    multiOwner: example.goal === "inherit", soilClass: "DRY", irrigation: "RAINFED", roadAccess: "VILLAGE_TAR",
    ptclGrantFlag: false, col11EncumbranceInr: example.goal === "borrow" ? 100000 : 0, col12CultivatorMismatch: false });
  if (example.goal === "sell") await save("/price", { guidancePerAcreInr: 500000, guidanceSource: "Fictional showcase rate", sales: [] });
  return made.id;
}

export function ShowcaseCases({ onPrepared }: { onPrepared: () => void }) {
  const { t } = useText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ids, setIds] = useState<Partial<Record<typeof examples[number]["goal"], string>>>({});
  const preparing = useRef(false);
  if (session?.role !== "OPERATOR") return null;
  const prepare = async () => {
    if (preparing.current) return;
    preparing.current = true;
    setBusy(true);
    setError("");
    try {
      for (const example of examples) {
        const id = await prepareCase(example);
        setIds(previous => ({ ...previous, [example.goal]: id }));
      }
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : "INTERNAL_ERROR");
    } finally {
      preparing.current = false;
      setBusy(false);
      onPrepared();
    }
  };
  return <Card title={t("showcaseTitle")} actions={<Button kind="quiet" disabled={busy} onClick={() => void prepare()}>{t(busy ? "showcasePreparing" : "showcasePrepare")}</Button>}>
    <p className="muted">{t("showcaseIntro")}</p>
    <ul>{examples.map(({ goal, tab }) => <li key={goal}>{ids[goal]
      ? <a href={"#/case/" + ids[goal] + "/" + tab}>{t("showcase_" + goal)}</a>
      : t("showcase_" + goal)}</li>)}</ul>
    {error && <p role="alert">{t("showcaseFailed")} {t(error)}</p>}
  </Card>;
}
