import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { request, session, setSession, signIn, type Role } from "./api";
import { CasePage } from "./case";
import { CasesPage } from "./cases";
import { Public } from "./public";
import { AdminPage, GrievancePage, PartnerPage, ReportPage, ReviewPage, RightsPage, ScriptsPage } from "./staff";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-kannada";
import { Brand, Icon } from "./art";
import "./styles.css";
import { Button, go, LangContext, ToastContext, useCases, useText, type Lang } from "./ui";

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
const idleMs = 10 * 60_000;

/** The product in one screen, then staff sign-in. The role comes from the account, never from a choice on screen. */
function SignIn({ onDone, language }: { onDone: () => void; language: React.ReactNode }) {
  const { t } = useText();
  const [note, setNote] = useState<{ tone: string; text: string } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setNote(null);
    try { await action(); }
    catch (failure) { setNote({ tone: "bad", text: (failure as Error).message }); }
    finally { setBusy(false); }
  };
  return <main className="signin" id="content">
    <section className="signin-brand">
      <Brand />
      <div>
        <h1>{t("heroOne")} {t("heroTwo")}</h1>
        <p>{t("whatIs")}</p>
        <ul className="points">{[1, 2, 3].map(step => <li key={step}><Icon name="check" /><div><strong>{t("how" + step)}</strong><p>{t("how" + step + "Text")}</p></div></li>)}</ul>
      </div>
      <small>{t("footer")}</small>
    </section>
    <section className="signin-panel">
      <div className="row"><a href="#/public">{t("publicPages")}</a>{language}</div>
      <div className="signin-box">
        <h2>{t("signInAs")}</h2>
        <p className="muted">{t("environment")}</p>
        {note && <p className={"notice notice-" + note.tone} role="alert">{t(note.text)}</p>}
        <form className="stack" onSubmit={event => { event.preventDefault(); void run(async () => { await signIn(email, password); onDone(); }); }}>
          <label className="field"><span>{t("email")}</span><input type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} /></label>
          <label className="field"><span>{t("password")}</span><input type={shown ? "text" : "password"} autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={shown} onChange={event => setShown(event.target.checked)} /><span>{t("showPassword")}</span></label>
          <button className="btn" disabled={busy}>{busy && <span className="spinner" />}{t("signIn")}</button>
          <button type="button" className="btn btn-quiet" disabled={busy || !email} onClick={() => void run(async () => {
            await request("/desk/reset", { body: { email } });
            setNote({ tone: "ok", text: "resetSent" });
          })}>{t("forgot")}</button>
        </form>
      </div>
    </section>
  </main>;
}

/** Ctrl+K: jump to a page or a case. A native dialog gives focus trapping and Escape for free. */
function Palette({ pages, close }: { pages: { path: string; label: string }[]; close: () => void }) {
  const { t } = useText();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const cases = useCases(!["ADMIN", "DLSA_PARTNER"].includes(session!.role));
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const all = [...pages.map(page => ({ path: page.path, text: t(page.label), hint: "", icon: page.path })),
    ...(cases.data ?? []).map(row => ({ path: "case/" + row.id, text: t("file_" + row.goal) + " · " + row.id.slice(0, 8), hint: t(row.stage), icon: "cases" }))];
  const found = all.filter(item => (item.text + " " + item.path + " " + item.hint).toLowerCase().includes(query.toLowerCase())).slice(0, 9);
  const open = (path: string) => { close(); go("/" + path); };
  return <dialog ref={ref} className="palette" onClose={close} onClick={event => { if (event.target === ref.current) close(); }}>
    <input autoFocus aria-label={t("search")} placeholder={t("quickFind")} value={query} onChange={event => { setQuery(event.target.value); setAt(0); }}
      onKeyDown={event => {
        if (event.key === "ArrowDown") { event.preventDefault(); setAt(Math.min(at + 1, found.length - 1)); }
        if (event.key === "ArrowUp") { event.preventDefault(); setAt(Math.max(at - 1, 0)); }
        if (event.key === "Enter" && found[at]) open(found[at]!.path);
      }} />
    <ul>{found.map((item, index) => <li key={item.path}><button type="button" aria-selected={index === at} onMouseEnter={() => setAt(index)} onClick={() => open(item.path)}>
      <Icon name={item.icon} />{item.text}<span className="muted">{item.hint}</span></button></li>)}</ul>
  </dialog>;
}

function Shell({ route, language, onSignOut }: { route: string[]; language: React.ReactNode; onSignOut: () => void }) {
  const { t } = useText();
  const role = session!.role;
  const items = nav.filter(item => item.roles.includes(role));
  const [section = "", id, tab] = route;
  const [finding, setFinding] = useState(false);
  const page = section === "case" && id ? <CasePage key={id} id={id} tab={tab ?? "overview"} />
    : section === "review" ? <ReviewPage /> : section === "cases" ? <CasesPage /> : section === "rights" ? <RightsPage />
    : section === "grievances" ? <GrievancePage /> : section === "report" ? <ReportPage /> : section === "scripts" ? <ScriptsPage />
    : section === "admin" ? <AdminPage /> : section === "partner" ? <PartnerPage /> : null;
  const allowed = section === "case" || items.some(item => item.path === section);
  useEffect(() => { if (!allowed) go("/" + items[0]!.path); }, [allowed, items]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setFinding(true); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return <div className="app">
    <a className="skip" href="#content" onClick={event => { event.preventDefault(); document.getElementById("content")?.focus(); }}>{t("skip")}</a>
    <aside className="side">
      <Brand />
      <nav aria-label={t("appName")}>
        {items.map(item => <a key={item.path} href={"#/" + item.path} aria-current={section === item.path || (section === "case" && item.path === "cases") ? "page" : undefined}><Icon name={item.path} />{t(item.label)}</a>)}
        <a href="#/public"><Icon name="public" />{t("publicPages")}</a>
      </nav>
      <span className="grow" />
      <div className="env"><i />{t("environment")}</div>
    </aside>
    <div className="main">
      <header className="top">
        <button type="button" className="searchbtn" onClick={() => setFinding(true)}><Icon name="search" />{t("quickFind")}<kbd>Ctrl K</kbd></button>
        <span className="grow" />
        {language}
        <div className="user"><i aria-hidden="true">{t(role).slice(0, 1)}</i>{t(role)}</div>
        <Button kind="quiet" onClick={onSignOut}><Icon name="out" />{t("signOut")}</Button>
      </header>
      <main className="content" id="content" tabIndex={-1}>{allowed && page}</main>
      <footer className="foot">{t("footer")}</footer>
    </div>
    {finding && <Palette pages={items} close={() => setFinding(false)} />}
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
