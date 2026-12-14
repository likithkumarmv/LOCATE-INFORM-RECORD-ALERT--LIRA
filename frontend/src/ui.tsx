import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, org, request, session, type CaseSummary, type Page } from "./api";
import { text } from "./i18n";

export type Lang = "kn" | "en";
export const LangContext = createContext<Lang>("kn");
/** `t` translates a key or API code; `explain` also handles "CODE:detail" reasons, mapping person ids to H tokens. */
export function useText() {
  const lang = useContext(LangContext);
  const t = useCallback((key: string) => text[key]?.[lang === "en" ? 0 : 1] ?? key, [lang]);
  const explain = (code: string, tokens: Record<string, string> = {}) => {
    const [head = "", ...rest] = code.split(":");
    const detail = rest.map(part => tokens[part] ?? t(part)).join(", ");
    return t(head === "FROZEN" ? "FROZEN_REASON" : head) + (detail ? " (" + detail + ")" : "");
  };
  return { t, explain, lang };
}

type Toast = { tone: "info" | "ok" | "bad"; message: string; retry?: () => void };
export const ToastContext = createContext<(toast: Toast | null) => void>(() => {});

/**
 * One save: a fixed idempotency key, so "retry" after a dropped connection never creates a second record.
 * Returns the reply, or undefined when it failed (the form keeps what was typed).
 */
export function useSave(reload: () => void = () => {}) {
  const toast = useContext(ToastContext);
  const { t } = useText();
  const [busy, setBusy] = useState(false);
  const save = async <T,>(path: string, body: unknown, version?: number): Promise<T | undefined> => {
    const key = crypto.randomUUID();
    const attempt = async (): Promise<T | undefined> => {
      setBusy(true);
      toast({ tone: "info", message: t("saving") });
      try {
        const result = await request<T & { status?: string }>(path, { body, version, key });
        const status = result.status && t(result.status) !== result.status ? " · " + t(result.status) : "";
        toast({ tone: "ok", message: t("saved") + status });
        reload();
        return result;
      } catch (error) {
        const { code, status } = error as ApiError;
        if (status === 0 || status >= 500) toast({ tone: "bad", message: t("notSaved"), retry: () => void attempt() });
        else toast({ tone: "bad", message: t(code) });
        if (code === "REVISION_CONFLICT") reload();
        return undefined;
      } finally { setBusy(false); }
    };
    return attempt();
  };
  return { save, busy };
}

/** Loads a GET and keeps the old data on screen while reloading, so forms below are never remounted. */
export function useLoad<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: ApiError }>({ path });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    request<T>(path).then(data => { if (live) setState({ path, data }); }, (error: ApiError) => { if (live) setState({ path, error }); });
    return () => { live = false; };
  }, [path, tick]);
  const current = state.path === path ? state : { data: undefined, error: undefined };
  return { data: current.data, error: current.error, loading: Boolean(path) && !current.data && !current.error, reload: useCallback(() => setTick(value => value + 1), []) };
}

/** Every case this seat may see, newest first. The API pages oldest first, so all pages are read. */
export function useCases(enabled = true) {
  const load = useCallback(async () => {
    const items: CaseSummary[] = [];
    let cursor: string | null = null;
    const seen = new Set<string>();
    do {
      const next: Page<CaseSummary> = await request(org() + "/cases?limit=50" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""));
      items.push(...next.items);
      cursor = next.cursor;
      if (cursor && seen.has(cursor)) throw new ApiError("INTERNAL_ERROR", 500);
      if (cursor) seen.add(cursor);
    } while (cursor);
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, []);
  const [state, setState] = useState<{ data?: CaseSummary[]; error?: ApiError }>({});
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    if (enabled) load().then(data => { if (live) setState({ data }); }, (error: ApiError) => { if (live) setState({ error }); });
    return () => { live = false; };
  }, [enabled, load, tick]);
  return { ...state, loading: enabled && !state.data && !state.error, reload: useCallback(() => setTick(value => value + 1), []) };
}

export function Card({ title, actions, children, tone }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; tone?: "warn" | "bad" | "ok" }) {
  return <section className={"card" + (tone ? " card-" + tone : "")}>
    {(title || actions) && <header className="card-head">{title && <h2>{title}</h2>}<div className="row">{actions}</div></header>}
    {children}
  </section>;
}
/** Status is always written out; colour only repeats it. */
export function Badge({ tone = "plain", children }: { tone?: "ok" | "warn" | "bad" | "info" | "plain"; children: ReactNode }) {
  return <span className={"badge badge-" + tone}>{children}</span>;
}
export const toneFor = (status?: string) => status === "HEARD_CONFIRMED" || status === "COMPLETE" || status === "PAID" || status === "CLEAR" ? "ok"
  : status === "NOT_REACHED_NOT_INFORMED" || status === "INCOMPLETE" || status === "HEARD_DISPUTED" || status === "FROZEN" || status === "RED" ? "bad"
  : status === "NOT_STARTED" || !status ? "plain" : "warn";

/** The same opening on every desk page: what this is, what you can do, and the figures that matter, over a drawing of the fields. */
export function PageHead({ icon, title, note, stats = [], children }: { icon: ReactNode; title: string; note?: string; stats?: [string, ReactNode][]; children?: ReactNode }) {
  return <header className="pagehead">
    <svg className="fields" viewBox="0 0 600 200" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <circle cx="470" cy="62" r="26" fill="#f0cb5c" opacity=".9" />
      <path d="M0 140C90 96 180 118 270 100s190-44 330-8v108H0z" fill="#2f6b42" opacity=".55" />
      <path d="M0 168c120-44 240-8 360-34s170-22 240-6v72H0z" fill="#4f9e4c" opacity=".6" />
      <path d="M140 200c60-40 180-58 300-52M220 200c60-30 150-44 250-38M310 200c50-20 130-30 210-22M410 200c40-10 90-14 140-8" stroke="#f0cb5c" strokeWidth="3" fill="none" opacity=".45" />
      <path d="M0 190c140-30 300 6 600-22v32H0z" fill="#1d4a37" />
    </svg>
    <div className="pagehead-main">
      <span className="pagehead-icon">{icon}</span>
      <div><h1>{title}</h1>{note && <p>{note}</p>}</div>
      {children && <div className="row pagehead-actions">{children}</div>}
    </div>
    {stats.length > 0 && <dl className="pagehead-stats">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
  </header>;
}
/** A numbered explanation beside a form, so the reader knows what happens next. */
export function Steps({ title, keys }: { title: string; keys: string[] }) {
  const { t } = useText();
  return <Card title={t(title)}><ol className="guide">{keys.map(key => <li key={key}>{t(key)}</li>)}</ol></Card>;
}

export function Empty({ children }: { children?: ReactNode }) {
  const { t } = useText();
  return <p className="empty">{children ?? t("empty")}</p>;
}
export function State({ loading, error }: { loading: boolean; error?: ApiError }) {
  const { t } = useText();
  if (loading) return <p className="empty" aria-busy="true"><span className="spinner" aria-hidden="true" /> {t("loading")}</p>;
  return error ? <p className="notice notice-bad">{t(error.code)}</p> : null;
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  const { t } = useText();
  return <label className={"field" + (wide ? " field-wide" : "")}><span>{t(label)}</span>{children}</label>;
}
export function Select({ name, options, blank, value, onChange, label, required }: {
  name?: string; options: readonly string[]; blank?: boolean; value?: string; onChange?: (value: string) => void; label?: (value: string) => string; required?: boolean;
}) {
  const { t } = useText();
  return <select name={name} required={required} {...(value === undefined ? {} : { value })} onChange={event => onChange?.(event.target.value)}>
    {blank && <option value="">—</option>}
    {options.map(option => <option key={option} value={option}>{(label ?? t)(option)}</option>)}
  </select>;
}
export function Check({ name, label, defaultChecked, required }: { name: string; label: string; defaultChecked?: boolean; required?: boolean }) {
  const { t } = useText();
  return <label className="check"><input type="checkbox" name={name} defaultChecked={defaultChecked} required={required} /><span>{t(label)}</span></label>;
}
/** A form whose values arrive as an object, blanks left out. It resets only when `onSubmit` reports success. */
export function Form({ onSubmit, submit, busy, children }: { onSubmit: (values: Record<string, string>) => Promise<unknown> | void; submit: string; busy?: boolean; children?: ReactNode }) {
  const { t } = useText();
  const ref = useRef<HTMLFormElement>(null);
  const draftKey = "lira-draft:" + session?.uid + ":" + location.hash + ":" + submit;
  const [draftStatus, setDraftStatus] = useState("");
  const restore = () => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? "null") as Record<string, string> | null;
      if (!saved || !ref.current) return setDraftStatus("No draft saved in this tab.");
      for (const control of Array.from(ref.current.elements)) if ((control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) && control.name in saved && control.type !== "password" && control.type !== "file") {
        if (control instanceof HTMLInputElement && ["checkbox", "radio"].includes(control.type)) control.checked = saved[control.name] === control.value;
        else control.value = saved[control.name]!;
        control.dispatchEvent(new Event("change", { bubbles: true }));
      }
      setDraftStatus("Draft restored. Review before submitting.");
    } catch { setDraftStatus("Draft could not be restored."); }
  };
  return <form ref={ref} className="form" onSubmit={async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries([...new FormData(event.currentTarget)].filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== ""));
    if (await onSubmit(values) !== undefined) { ref.current?.reset(); sessionStorage.removeItem(draftKey); setDraftStatus(""); }
  }}>{children}<button className="btn" disabled={busy}>{t(submit)}</button>
    {session?.practice && <div className="row"><Button kind="quiet" onClick={() => {
      if (!ref.current) return;
      const values = Object.fromEntries(Array.from(ref.current.elements).flatMap(control => {
        if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) || !control.name || ["password", "file"].includes(control.type)) return [];
        return [[control.name, control instanceof HTMLInputElement && ["checkbox", "radio"].includes(control.type) ? control.checked ? control.value : "" : control.value]];
      }));
      try { sessionStorage.setItem(draftKey, JSON.stringify(values)); setDraftStatus("Synthetic draft saved in this tab."); } catch { setDraftStatus("Draft storage unavailable."); }
    }}>Save practice draft</Button><Button kind="quiet" onClick={restore}>Restore practice draft</Button><span role="status">{draftStatus}</span></div>}
  </form>;
}
export function Button({ onClick, children, kind, disabled }: { onClick: () => void; children: ReactNode; kind?: "quiet" | "danger"; disabled?: boolean }) {
  return <button type="button" className={"btn" + (kind ? " btn-" + kind : "")} disabled={disabled} onClick={onClick}>{children}</button>;
}
export const day = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)) + " IST";
export const go = (path: string) => { location.hash = path; };

/** A number that counts up to its value. */
export function Count({ to }: { to: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(to);
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const part = Math.min(1, (now - start) / 700);
      setShown(Math.round(to * (1 - (1 - part) ** 3)));
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <>{shown}</>;
}
