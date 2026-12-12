import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { session, setSession, signIn, type Role } from "./api";
import { CasePage } from "./case";
import { CasesPage } from "./cases";
import { Public } from "./public";
import { AdminPage, GrievancePage, PartnerPage, ReportPage, ReviewPage, RightsPage, ScriptsPage } from "./staff";
import "@fontsource-variable/instrument-sans";
import "@fontsource/fraunces/600.css";
import "@fontsource/tiro-kannada/400.css";
import { HeirMap } from "./art";
import "./styles.css";
import { Button, go, LangContext, ToastContext, useText, type Lang } from "./ui";

const nav: { path: string; label: string; roles: Role[] }[] = [
  { path: "review", label: "navReview", roles: ["CENTRAL_REVIEWER", "REVIEWER"] },
  { path: "cases", label: "navCases", roles: ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"] },
  { path: "partner", label: "navPartner", roles: ["DLSA_PARTNER"] },
  { path: "admin", label: "navAdmin", roles: ["ADMIN"] },
  { path: "rights", label: "navRights", roles: ["CENTRAL_REVIEWER", "SAFETY_LEAD"] },
  { path: "grievances", label: "navGrievances", roles: ["OPERATOR", "CENTRAL_REVIEWER", "SAFETY_LEAD"] },
  { path: "report", label: "navReport", roles: ["CENTRAL_REVIEWER", "SAFETY_LEAD", "ADMIN"] },
  { path: "scripts", label: "navScripts", roles: ["CENTRAL_REVIEWER", "REVIEWER"] },
];
const seats: [string, Role][] = [["operator", "OPERATOR"], ["reviewer", "REVIEWER"], ["central", "CENTRAL_REVIEWER"], ["safety", "SAFETY_LEAD"], ["admin", "ADMIN"], ["partner", "DLSA_PARTNER"]];
const idleMs = 10 * 60_000;

/** The front door: what LiRA does, then a desk for each role. */
function SignIn({ onDone, language }: { onDone: () => void; language: React.ReactNode }) {
  const { t } = useText();
  const [error, setError] = useState("");
  return <main className="hero" id="content">
    <section className="hero-band">
      <div className="row between"><div className="logo"><i>ಲಿ</i> LiRA</div><div className="row">{language}<a href="#/public">{t("publicPages")}</a></div></div>
      <div className="hero-grid">
        <div>
          <h1>{t("heroOne")}<em>{t("heroTwo")}</em></h1>
          <p className="lede">{t("whatIs")}</p>
          <div className="hero-cta">
            <button type="button" className="btn btn-gold" onClick={() => document.getElementById("desks")?.scrollIntoView({ behavior: "smooth" })}>{t("openDesk")} ↓</button>
            <a href="#/public">{t("pubHelp")}</a>
          </div>
        </div>
        <HeirMap caption={t("mapCaption")} />
      </div>
    </section>
    <section className="band">
      <h2>{t("howTitle")}</h2>
      <ol className="how">{[1, 2, 3].map(step => <li key={step}><h3>{t("how" + step)}</h3><p className="muted">{t("how" + step + "Text")}</p></li>)}</ol>
    </section>
    <section className="band" id="desks" style={{ paddingTop: 0 }}>
      <h2>{t("signInAs")}</h2>
      <p className="notice notice-warn">{t("demo")}</p>
      {error && <p className="notice notice-bad" role="alert">{t(error)}</p>}
      <div className="desks">{seats.map(([seat, role]) => <button key={seat} className="desk" onClick={() => signIn(seat).then(onDone, (failure: Error) => setError(failure.message))}>
        <span className="glyph" aria-hidden="true">{t(role).slice(0, 1)}</span><div><h3>{t(role)}</h3><span className="muted">{t("role" + role)}</span></div><b aria-hidden="true">→</b></button>)}</div>
    </section>
    <footer className="foot">{t("footer")}</footer>
  </main>;
}

function Shell({ route, language, onSignOut }: { route: string[]; language: React.ReactNode; onSignOut: () => void }) {
  const { t } = useText();
  const role = session!.role;
  const items = nav.filter(item => item.roles.includes(role));
  const [section = "", id, tab] = route;
  const page = section === "case" && id ? <CasePage key={id} id={id} tab={tab ?? "overview"} />
    : section === "review" ? <ReviewPage /> : section === "cases" ? <CasesPage /> : section === "rights" ? <RightsPage />
    : section === "grievances" ? <GrievancePage /> : section === "report" ? <ReportPage /> : section === "scripts" ? <ScriptsPage />
    : section === "admin" ? <AdminPage /> : section === "partner" ? <PartnerPage /> : null;
  const allowed = section === "case" || items.some(item => item.path === section);
  useEffect(() => { if (!allowed) go("/" + items[0]!.path); }, [allowed, items]);
  return <div className="app">
    <a className="skip" href="#content" onClick={event => { event.preventDefault(); document.getElementById("content")?.focus(); }}>{t("skip")}</a>
    <header className="mast"><div className="mast-in">
      <div className="logo"><i>ಲಿ</i> LiRA</div>
      <nav aria-label={t("appName")}>
        {items.map(item => <a key={item.path} href={"#/" + item.path} aria-current={section === item.path ? "page" : undefined}>{t(item.label)}</a>)}
        <a href="#/public">{t("publicPages")}</a>
      </nav>
      <span className="badge badge-info">{t(role)}</span>{language}<Button kind="quiet" onClick={onSignOut}>{t("signOut")}</Button>
    </div></header>
      <main className="content" id="content" tabIndex={-1}>{allowed && page}</main>
    <footer className="foot">{t("footer")} · {t("demo")}</footer>
  </div>;
}

function App() {
  const [lang, setLang] = useState<Lang>(localStorage.getItem("lang") === "en" ? "en" : "kn");
  const [route, setRoute] = useState(location.hash);
  const [, setSeat] = useState(session?.uid);
  const [toast, setToast] = useState<{ tone: string; message: string; retry?: () => void } | null>(null);
  useEffect(() => { const change = () => setRoute(location.hash); addEventListener("hashchange", change); return () => removeEventListener("hashchange", change); }, []);
  useEffect(() => { document.documentElement.lang = lang; localStorage.setItem("lang", lang); }, [lang]);
  useEffect(() => {
    if (!toast || toast.retry || toast.tone === "info") return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const signOut = useCallback((message = "") => {
    setSession(null); setSeat(undefined); location.hash = ""; setToast(message ? { tone: "info", message, retry: () => setToast(null) } : null);
  }, []);
  // Sign-in tokens last an hour online: go back to the desks instead of showing errors.
  useEffect(() => { const expired = () => signOut(); addEventListener("lira:expired", expired); return () => removeEventListener("lira:expired", expired); }, [signOut]);
  // Shared desk PCs: sign out after ten idle minutes.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => { if (session) signOut(lang === "en" ? "Signed out after 10 minutes without use" : "10 ನಿಮಿಷ ಬಳಸದ ಕಾರಣ ಸೈನ್ ಔಟ್ ಆಗಿದೆ"); }, idleMs); };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach(name => addEventListener(name, arm, { passive: true }));
    arm();
    return () => { clearTimeout(timer); events.forEach(name => removeEventListener(name, arm)); };
  }, [lang, signOut]);

  const parts = route.replace(/^#\//, "").split("/").filter(Boolean);
  const language = <button type="button" className="btn btn-quiet" onClick={() => setLang(lang === "en" ? "kn" : "en")}>{lang === "en" ? "ಕನ್ನಡ" : "English"}</button>;
  return <LangContext.Provider value={lang}><ToastContext.Provider value={setToast}>
    {parts[0] === "public" ? <Public page={parts[1] ?? "help"} language={language} />
      : session ? <Shell key={session.uid} route={parts} language={language} onSignOut={() => signOut()} />
      : <SignIn language={language} onDone={() => setSeat(session?.uid)} />}
    <div aria-live="polite">{toast && <div className={"toast toast-" + toast.tone}><span>{toast.message}</span>
      {toast.retry && <button type="button" onClick={() => { const retry = toast.retry!; setToast(null); retry(); }}>{toast.tone === "bad" ? (lang === "en" ? "Retry" : "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ") : "OK"}</button>}</div>}</div>
  </ToastContext.Provider></LangContext.Provider>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
