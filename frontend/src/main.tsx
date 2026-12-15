import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { session, setSession, type Role } from "./api";
import { CasePage } from "./case";
import { CasesPage } from "./cases";
import { Public } from "./public";
import { AdminPage, GrievancePage, PartnerPage, ReportPage, ReviewPage, RightsPage, ScriptsPage } from "./staff";
import { FieldPage } from "./field";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-kannada";
import { Brand, Icon } from "./art";
import { text } from "./i18n";
import { startMotion, transition } from "./motion";
import { Landing } from "./landing";
import { DemoPage } from "./demo";
import "./styles.css";
import "./workspace.css";
import "./demo.css";
import "./demo-lab.css";
import { go, LangContext, ToastContext, useCases, useText, type Lang } from "./ui";

const nav: { path: string; label: string; roles: Role[] }[] = [
  { path: "review", label: "navReview", roles: ["CENTRAL_REVIEWER", "REVIEWER"] },
  { path: "cases", label: "navCases", roles: ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"] },
  { path: "partner", label: "navPartner", roles: ["DLSA_PARTNER"] },
  { path: "admin", label: "navAdmin", roles: ["ADMIN"] },
  { path: "rights", label: "navRights", roles: ["CENTRAL_REVIEWER", "SAFETY_LEAD"] },
  { path: "field", label: "navField", roles: ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"] },
  { path: "grievances", label: "navGrievances", roles: ["OPERATOR", "CENTRAL_REVIEWER", "SAFETY_LEAD"] },
  { path: "report", label: "navReport", roles: ["CENTRAL_REVIEWER", "SAFETY_LEAD", "ADMIN"] },
  { path: "scripts", label: "navScripts", roles: ["CENTRAL_REVIEWER", "REVIEWER"] },
];
const idleMs = 10 * 60_000;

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

function Shell({ route, tools, onSignOut }: { route: string[]; tools: React.ReactNode; onSignOut: () => void }) {
  const { t } = useText();
  const role = session!.role;
  const items = nav.filter(item => item.roles.includes(role));
  const [section = "", id, tab] = route;
  const [finding, setFinding] = useState(false);
  const allowed = section === "case" ? ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"].includes(role) : items.some(item => item.path === section);
  const page = !allowed ? null : section === "case" && id ? <CasePage key={id} id={id} tab={tab ?? "overview"} />
    : section === "review" ? <ReviewPage /> : section === "cases" ? <CasesPage /> : section === "rights" ? <RightsPage />
    : section === "field" ? <FieldPage /> : section === "grievances" ? <GrievancePage /> : section === "report" ? <ReportPage /> : section === "scripts" ? <ScriptsPage />
    : section === "admin" ? <AdminPage /> : section === "partner" ? <PartnerPage /> : null;
  useEffect(() => { if (!allowed) go("/" + items[0]!.path); }, [allowed, items]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setFinding(true); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return <div className="main shell">
    <a className="skip" href="#content" onClick={event => { event.preventDefault(); document.getElementById("content")?.focus(); }}>{t("skip")}</a>
    <aside className="side">
      <Brand />
      <button type="button" className="searchbtn" aria-label={t("quickFind")} onClick={() => setFinding(true)}><Icon name="search" /><span>{t("findShort")}</span><kbd>Ctrl K</kbd></button>
      <nav className="side-nav" aria-label={t("appName")}>
        {items.map(item => <a key={item.path} href={"#/" + item.path} aria-current={section === item.path || (section === "case" && item.path === "cases") ? "page" : undefined}><Icon name={item.path} />{t(item.label)}</a>)}
        <a href="#/public"><Icon name="public" />{t("publicPages")}</a>
      </nav>
      <div className="side-foot">
        <div className="user"><i aria-hidden="true">{t(role).slice(0, 1)}</i><span>{t(role)}<small>{t("pilotVillage")}</small></span></div>
        <div className="row">{tools}<button type="button" className="iconbtn" aria-label={t("signOut")} title={t("signOut")} onClick={onSignOut}><Icon name="out" /></button></div>
      </div>
    </aside>
    <div className="stage">
      <main className="content" id="content" tabIndex={-1}>{allowed && page}</main>
      <footer className="foot">{t("footer")}<div className="env"><i />{t("environment")}</div></footer>
    </div>
    {finding && <Palette pages={items} close={() => setFinding(false)} />}
  </div>;
}

function App() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    addEventListener("online", update); addEventListener("offline", update);
    return () => { removeEventListener("online", update); removeEventListener("offline", update); };
  }, []);
  const [lang, setLang] = useState<Lang>(localStorage.getItem("lang") === "en" ? "en" : "kn");
  const [route, setRoute] = useState(location.hash);
  const [, setSeat] = useState(session?.uid);
  const [toast, setToast] = useState<{ tone: string; message: string; retry?: () => void } | null>(null);
  const [theme, setTheme] = useState(localStorage.getItem("theme") === "light" ? "light" : "dark");
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("theme", theme); }, [theme]);
  useEffect(() => { const change = () => transition(() => flushSync(() => setRoute(location.hash))); addEventListener("hashchange", change); return () => removeEventListener("hashchange", change); }, []);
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
  const languageButton = <button type="button" className="iconbtn" onClick={() => setLang(lang === "en" ? "kn" : "en")}>{lang === "en" ? "ಕನ್ನಡ" : "English"}</button>;
  const tools = <>
    {languageButton}
    <button type="button" className="iconbtn" aria-label={text.theme![lang === "en" ? 0 : 1]} aria-pressed={theme === "light"} onClick={event => {
      const next = theme === "dark" ? "light" : "dark";
      transition(() => { document.documentElement.dataset.theme = next; flushSync(() => setTheme(next)); }, { x: event.clientX, y: event.clientY });
    }}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>
  </>;
  return <LangContext.Provider value={lang}><ToastContext.Provider value={setToast}>
    {!online && <p role="status" className="notice notice-warn">{lang === "en" ? "Offline. In an open case, use Offline drafts to save a land profile or record reading. Reconnect to view current records or sync a draft." : "ಸಂಪರ್ಕ ಇಲ್ಲ. ತೆರೆದ ಕಡತದಲ್ಲಿ ಭೂ ವಿವರ ಅಥವಾ ದಾಖಲೆ ಓದನ್ನು ಆಫ್‌ಲೈನ್ ಕರಡಾಗಿ ಉಳಿಸಿ. ಹಾಲಿ ದಾಖಲೆ ನೋಡಲು ಅಥವಾ ಕರಡು ಸಲ್ಲಿಸಲು ಮತ್ತೆ ಸಂಪರ್ಕಿಸಿ."}</p>}
    {parts[0] === "demo" ? <DemoPage scenario={parts[1]} language={languageButton} />
      : parts[0] === "public" ? <Public page={parts[1] ?? "help"} language={tools} />
      : session ? <Shell key={session.uid} route={parts} tools={tools} onSignOut={() => signOut()} />
      : <Landing language={languageButton} onDone={() => { scrollTo(0, 0); setSeat(session?.uid); }} />}
    <div aria-live="polite">{toast && <div className={"toast toast-" + toast.tone}><span>{toast.message}</span>
      {toast.retry && <button type="button" onClick={() => { const retry = toast.retry!; setToast(null); retry(); }}>{toast.tone === "bad" ? (lang === "en" ? "Retry" : "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ") : "OK"}</button>}</div>}</div>
  </ToastContext.Provider></LangContext.Provider>;
}

startMotion();
if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
