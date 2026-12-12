/** Small shared visuals: line icons, heir chips and progress. Drawn here, so nothing is downloaded. */
import type { Person } from "./api";
import { useText } from "./ui";

const paths: Record<string, string> = {
  review: "M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9",
  cases: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  partner: "M12 3l8 4v5c0 5-3.5 8-8 9-4.500-1-8-4-8-9V7z",
  admin: "M4 7h10M18 7h2M4 17h4M12 17h8M14 4v6M8 14v6",
  rights: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z",
  grievances: "M4 5h16v11H9l-5 4z",
  report: "M5 20V10M12 20V4M19 20v-7",
  scripts: "M6 3h9l4 4v14H6zM9 12h7M9 16h7",
  public: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4",
  check: "M5 13l4 4L19 7",
  arrow: "M5 12h14M13 6l6 6-6 6",
  phone: "M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2",
  plus: "M12 5v14M5 12h14",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.500 1.500M17.500 17.500L19 19M5 19l1.500-1.500M17.500 6.500L19 5",
  overview: "M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 8v4l3 2",
  family: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 20a6 6 0 0 1 12 0M16 11a3 3 0 0 0 0-6M17 14a6 6 0 0 1 4 6",
  documents: "M6 3h9l4 4v14H6zM15 3v4h4M9 13h7M9 17h4",
  contacts: "M6 4h13v16H6zM3 8h3M3 16h3M12.500 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9.500 16a3 3 0 0 1 6 0",
  outreach: "M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2M14 4a6 6 0 0 1 6 6M14 8a2 2 0 0 1 2 2",
  statements: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
  submit: "M4 12l16-8-6 16-3-7zM11 13l9-9",
  alerts: "M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4",
  checks: "M12 3l8 4v5c0 5-3.500 8-8 9-4.500-1-8-4-8-9V7zM9 12l2 2 4-4",
  assist: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 16v4M17 18h4",
  land: "M3 7l7-3 11 3-1 11-9 3-8-3zM10 4l1 17M3 12l17 1",
  records: "M4 7V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-2M7 12h10",
  money: "M7 5h10M7 9h10M13 19l-6-6h3a4 4 0 0 0 0-8",
  dossiers: "M5 4h11l3 3v13H5zM9 13l2 2 4-4",
  moon: "M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  board: "M4 4h4v16H4zM10 4h4v11h-4zM16 4h4v7h-4z",
  out: "M9 4H5v16h4M15 8l4 4-4 4M19 12H9",
};
export function Icon({ name, size = 18 }: { name: keyof typeof paths | string; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
export function Brand() {
  return <a className="logo" href="#/" aria-label="LiRA, home" onClick={() => scrollTo({ top: 0, behavior: "smooth" })}><svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
    <defs><linearGradient id="brand" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f0cb5c" /><stop offset="1" stopColor="#3f9e76" /></linearGradient></defs>
    <rect width="32" height="32" rx="10" fill="url(#brand)" /><path d="M8 9l8-2 9 3-1 14-9 2-8-3z M16 7l-1 19 M8 16l17 1" fill="none" stroke="#0c1c10" strokeWidth="1.8" strokeLinejoin="round" /></svg><span>LiRA</span></a>;
}

const tones: Record<string, string> = {
  HEARD_CONFIRMED: "ok", HEARD_DISPUTED: "bad", NOT_REACHED_NOT_INFORMED: "bad", DECLINED_CONTACT: "bad",
  IN_PROGRESS: "warn", HEARD_NOT_CONFIRMED: "warn", PENDING_PRIVATE_CONFIRMATION: "warn",
};
/** One chip per heir. The title and the hidden text say the status, never colour alone. */
export function Heirs({ people }: { people: Person[] }) {
  const { t } = useText();
  return <ul className="heirs">{people.map(person => {
    const status = t(person.contactStatus ?? (person.protected ? "protected" : "NOT_STARTED"));
    return <li key={person.id} className={"heir heir-" + (tones[person.contactStatus ?? ""] ?? "none")} title={person.displayToken + " · " + status}>
      <span aria-hidden="true">{person.displayToken}</span><span className="sr">{person.displayToken} {status}</span></li>;
  })}</ul>;
}

export function Progress({ done, total }: { done: number; total: number }) {
  return <div className="progress"><div className="bar" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total || 1}>
    <i style={{ width: (total ? (done / total) * 100 : 0) + "%" }} /></div><span>{done}/{total}</span></div>;
}
