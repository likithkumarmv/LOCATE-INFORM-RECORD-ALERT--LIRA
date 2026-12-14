import { useEffect, useRef, useState, type ReactNode } from "react";
import { request, signIn } from "./api";
import { Brand, Icon } from "./art";
import type { Node } from "./family";
import { Land } from "./land";
import { useText } from "./ui";
import { MissingDemo, TryCall } from "./trycall";
import { celebrate } from "./motion";

/** A made-up family: it shows what LiRA does, and the page says so. */
const family = ["H1", "H2", "H3", "H4", "H5"].map((token, index) => ({ id: token, token, kin: index === 0 ? "SPOUSE" : "CHILD", ...(index === 4 ? { via: "H4" } : {}) }));
type Look = { tone: Node["tone"]; status: string; calling?: boolean };
const plain: Look = { tone: "plain", status: "NOT_STARTED" }, calling: Look = { tone: "warn", status: "IN_PROGRESS", calling: true },
  heard: Look = { tone: "ok", status: "HEARD_CONFIRMED" }, missed: Look = { tone: "bad", status: "NOT_REACHED_NOT_INFORMED" };
const chapters: Look[][] = [
  [heard, calling, heard, calling, missed],
  [plain, plain, plain, plain, plain],
  [heard, calling, heard, missed, calling],
  [heard, heard, heard, heard, heard],
  [heard, heard, heard, heard, heard],
];
const names = ["chapterTop", "how1", "how2", "how3", "staffSignIn"];

/** Staff sign-in in a native dialog. The role comes from the account, never from a choice on screen. */
function SignIn({ close, onDone }: { close: () => void; onDone: () => void }) {
  const { t } = useText();
  const ref = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState<{ tone: string; text: string } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setNote(null);
    try { await action(); }
    catch (failure) { setNote({ tone: "bad", text: (failure as Error).message }); }
    finally { setBusy(false); }
  };
  return <dialog ref={ref} className="gate" onClose={close} onClick={event => { if (event.target === ref.current) close(); }}>
    <div className="gate-body">
      <div className="row between"><h2>{t("signInAs")}</h2><button type="button" className="iconbtn" aria-label={t("cancel")} onClick={close}>✕</button></div>
      <p className="muted">{t("environment")}</p>
      {note && <p className={"notice notice-" + note.tone} role="alert">{t(note.text)}</p>}
      <form className="stack" onSubmit={event => { event.preventDefault(); void run(async () => { await signIn(email, password); onDone(); }); }}>
        <label className="field"><span>{t("email")}</span><input type="email" autoFocus autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label className="field"><span>{t("password")}</span><input type={shown ? "text" : "password"} autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={shown} onChange={event => setShown(event.target.checked)} /><span>{t("showPassword")}</span></label>
        <button className="btn" disabled={busy}>{busy && <span className="spinner" />}{t("signIn")}<Icon name="arrow" /></button>
        <button type="button" className="btn btn-quiet" disabled={busy || !email} onClick={() => void run(async () => {
          await request("/desk/reset", { body: { email } });
          setNote({ tone: "ok", text: "resetSent" });
        })}>{t("forgot")}</button>
      </form>
    </div>
  </dialog>;
}

/** The front door: the land fills the screen and the story moves the camera as you scroll. */
export function Landing({ onDone, language }: { onDone: () => void; language: ReactNode }) {
  const { t } = useText();
  const progress = useRef(0);
  const sections = useRef<(HTMLElement | null)[]>([]);
  const [chapter, setChapter] = useState(0);
  const [chosen, setChosen] = useState("");
  // Public pages link to #/signin, which opens the sign-in box straight away.
  const [gate, setGate] = useState(location.hash === "#/signin");
  const [trying, setTrying] = useState(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const open = () => { if (location.hash === "#/signin") setGate(true); };
    addEventListener("hashchange", open);
    return () => removeEventListener("hashchange", open);
  }, []);
  const [marks, setMarks] = useState<Look[] | null>(null);

  useEffect(() => {
    const read = () => {
      const room = document.documentElement.scrollHeight - innerHeight;
      progress.current = room > 0 ? scrollY / room * (names.length - 1) : 0;
      setChapter(Math.round(progress.current));
    };
    addEventListener("scroll", read, { passive: true });
    read();
    return () => removeEventListener("scroll", read);
  }, []);

  const go = (index: number) => sections.current[index]?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const nodes = family.map((person, index) => { const look = (chapter < 3 && marks?.[index]) || chapters[chapter]![index]!; return { ...person, ...look, status: t(look.status) }; });
  const picked = nodes.find(node => node.id === chosen);
  const heardCount = nodes.filter(node => node.tone === "ok").length;
  const busy = Boolean(marks?.some(mark => mark.calling));
  const all = Boolean(marks) && heardCount === family.length;
  useEffect(() => { if (all) celebrate(innerWidth / 2, innerHeight * .55); }, [all]);
  // Press to play what LiRA does: ring each heir; one does not answer until someone visits.
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (delay: number, work: () => void) => { timers.current.push(window.setTimeout(work, delay)); };
  const set = (index: number, look: Look) => setMarks(current => (current ?? family.map(() => plain)).map((old, at) => at === index ? look : old));
  const ring = (index: number) => { set(index, calling); setChosen(family[index]!.id); later(1500, () => set(index, index === 3 ? missed : heard)); };
  const callFamily = () => {
    timers.current.forEach(clearTimeout); timers.current = [];
    setMarks(family.map(() => plain));
    family.forEach((_, index) => later(index * 850, () => ring(index)));
  };
  const missedAt = nodes.findIndex(node => node.tone === "bad");
  const play = busy ? { label: "ringing", run: () => undefined }
    : marks && missedAt >= 0 ? { label: "visitMissed", run: () => { set(missedAt, calling); setChosen(family[missedAt]!.id); later(1500, () => set(missedAt, heard)); } }
    : marks && heardCount === family.length ? { label: "playAgain", run: () => { setMarks(null); setChosen(""); } }
    : { label: "callFamily", run: callFamily };
  const section = (index: number) => ({ ref: (element: HTMLElement | null) => { sections.current[index] = element; }, className: "scene-" + index + (chapter === index ? " on" : "") });

  return <main className="landing night" id="content">
    <Land className="sky3d" nodes={nodes} center={t("landCentre")} selected={chosen} onSelect={id => setChosen(id === chosen ? "" : id)} progress={progress}
      mood={(["dusk", "day", "dawn", "day", "night"] as const)[chapter]} />
    <div className="veil" data-side={chapter === 4 ? "mid" : chapter % 2 ? "right" : "left"} />
    <header className="land-top">
      <Brand />
      <nav aria-label={t("appName")}>{[1, 2, 3].map(index => <button key={index} type="button" aria-current={chapter === index ? "step" : undefined} onClick={() => go(index)}>{t(names[index]!)}</button>)}
        <a href="#/demo">{t("fullDemo")}</a>
        <button type="button" onClick={() => setTrying(true)}>{t("tryCall")}</button></nav>
      <span className="grow" />
      <a href="#/public/myland">{t("pubMyland")}</a>
      <a href="#/public">{t("publicPages")}</a>
      {language}
      <button type="button" className="btn" onClick={() => setGate(true)}>{t("staffSignIn")}</button>
    </header>

    <section {...section(0)}>
      <h1><span>{t("heroOne")}</span><span className="hot">{t("heroTwo")}</span></h1>
      <p>{t("whatIs")}</p>
      <div className="row">
        <a className="btn" href="#/demo">{t("fullDemo")}<Icon name="arrow" /></a>
        <button type="button" className="btn" onClick={() => setTrying(true)}><Icon name="phone" />{t("hearCall")}</button>
        <button type="button" className="btn btn-quiet" onClick={() => setMissing(true)}>{t("seeMissing")}</button>
        <button type="button" className="btn btn-quiet" onClick={() => setGate(true)}>{t("staffSignIn")}<Icon name="arrow" /></button>
      </div>
      {/* Narrow screens have no top menu, so the same choice sits here as a plain link. */}
      <a className="trylink" href="#/public/myland"><Icon name="family" />{t("pubMyland")}</a>
      <button type="button" className="trylink" onClick={() => go(1)}>{t("howWorks")}</button>
    </section>
    {[1, 2, 3].map(index => <section key={index} {...section(index)}>
      <b className="count" aria-hidden="true">{index}</b>
      <h2>{t("how" + index)}</h2>
      <p>{t("how" + index + "Text")}</p>
      {index === 2 && <div className="play">
        <button type="button" className="btn" disabled={busy} onClick={play.run}><Icon name="phone" />{t(play.label)}</button>
        <div className="tally" role="status"><b>{heardCount}/{family.length}</b><span>{t(heardCount === family.length ? "allHeard" : "heard")}</span>
          <i><em style={{ width: heardCount / family.length * 100 + "%" }} /></i></div>
      </div>}
    </section>)}
    <section {...section(4)}>
      <h2>{t("endTitle")}</h2>
      <p>{t("neverAsk")}</p>
      <div className="row">
        <a className="btn" href="#/demo">{t("fullDemo")}<Icon name="arrow" /></a>
        <button type="button" className="btn" onClick={() => setGate(true)}>{t("staffSignIn")}<Icon name="arrow" /></button>
        <a className="btn btn-quiet" href="#/public">{t("publicPages")}</a>
      </div>
      <p className="muted">{t("footer")}</p>
    </section>

    <div className="rail">{names.map((name, index) => <button key={name} type="button" aria-label={t(name)} aria-current={chapter === index ? "step" : undefined} onClick={() => go(index)} />)}</div>
    <div className="whisper">
      {picked
        ? <><b>{picked.token}</b><span>{t(picked.kin)}</span><span className={"badge badge-" + (picked.tone === "plain" ? "info" : picked.tone)}>{picked.status}</span>
          {picked.tone !== "ok" && !picked.calling && chapter < 3 && <button type="button" className="mini" onClick={() => { const index = family.findIndex(person => person.id === picked.id); setMarks(current => current ?? chapters[chapter]!); set(index, calling); later(1500, () => set(index, heard)); }}>{t("callOne")}</button>}</>
        : <span>{t("sampleHint")}</span>}
    </div>
    {trying && <TryCall close={() => setTrying(false)} />}
    {missing && <MissingDemo close={() => setMissing(false)} />}
    {gate && <SignIn close={() => { setGate(false); if (location.hash === "#/signin") history.replaceState(null, "", "#/"); }} onDone={onDone} />}
  </main>;
}
