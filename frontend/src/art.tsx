/** The visual language: survey-map parcels, heir seals and a rubber stamp. Drawn here, so nothing is downloaded. */
import type { Person } from "./api";
import { useText } from "./ui";

const seed = (text: string) => [...text].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);
const inks = ["#17493a", "#b0442a", "#8a6a12", "#2f6b4f"];

/** A small survey sketch that is always the same for the same case, so a file is recognisable at a glance. */
export function Parcel({ id, size = 64 }: { id: string; size?: number }) {
  let n = seed(id);
  const next = (range: number) => { n = Math.imul(n, 48271) >>> 0; return n % range; };
  const corners = [[8 + next(14), 8 + next(14)], [58 + next(14), 6 + next(16)], [56 + next(18), 56 + next(18)], [6 + next(16), 54 + next(18)]] as const;
  const [a, b, c, d] = corners;
  const cut = [(a[0] + b[0]) / 2 + next(12) - 6, (a[1] + b[1]) / 2];
  const end = [(d[0] + c[0]) / 2 + next(12) - 6, (d[1] + c[1]) / 2];
  const ink = inks[next(inks.length)]!;
  return <svg className="parcel" width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
    <polygon points={corners.join(" ")} fill={ink + "1f"} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
    <line x1={cut[0]} y1={cut[1]} x2={end[0]} y2={end[1]} stroke={ink} strokeWidth="1.5" strokeDasharray="4 3" />
    {corners.map(([x, y], index) => <circle key={index} cx={x} cy={y} r="3" fill="#fffaf0" stroke={ink} strokeWidth="1.5" />)}
  </svg>;
}

const sealState: Record<string, [string, string]> = {
  HEARD_CONFIRMED: ["ok", "✓"], HEARD_DISPUTED: ["bad", "!"], NOT_REACHED_NOT_INFORMED: ["missed", "✕"], DECLINED_CONTACT: ["missed", "–"],
  IN_PROGRESS: ["wait", "…"], HEARD_NOT_CONFIRMED: ["wait", "?"], PENDING_PRIVATE_CONFIRMATION: ["wait", "?"],
};
/** One seal per heir: filled when heard. The mark and the label say it too, never colour alone. */
export function Seals({ people }: { people: Person[] }) {
  const { t } = useText();
  return <ul className="seals">{people.map(person => {
    const [tone, mark] = sealState[person.contactStatus ?? ""] ?? ["none", ""];
    const status = t(person.contactStatus ?? (person.protected ? "protected" : "NOT_STARTED"));
    return <li key={person.id} className={"seal seal-" + tone} title={person.displayToken + " · " + status}>
      <span aria-hidden="true">{person.displayToken}</span><b aria-hidden="true">{mark}</b><span className="sr">{person.displayToken} {status}</span></li>;
  })}</ul>;
}

export function Stamp({ state }: { state: "COMPLETE" | "INCOMPLETE" }) {
  const { t } = useText();
  return <span className={"stamp stamp-" + (state === "COMPLETE" ? "ok" : "bad")}>{t(state)}</span>;
}

const plots: [string, string, number, number][] = [
  ["40,60 190,40 205,160 55,175", "H1", 118, 108], ["190,40 340,55 330,150 205,160", "H2", 265, 102], ["340,55 455,70 450,190 330,150", "H3", 395, 118],
  ["55,175 205,160 215,300 45,290", "H4", 126, 232], ["205,160 330,150 450,190 440,315 215,300", "H5", 322, 236],
];
/** The landing drawing: a parcel whose heirs are reached one by one. */
export function HeirMap({ caption }: { caption: string }) {
  return <figure className="heirmap">
    <svg viewBox="0 0 500 360" role="img" aria-label={caption}>
      <defs><pattern id="furrow" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><line x1="0" y1="0" x2="0" y2="10" stroke="#f1d58a" strokeWidth="1.2" opacity=".22" /></pattern></defs>
      {plots.map(([points, token, x, y], index) => <g key={token} className="plot" style={{ animationDelay: 0.5 + index * 0.55 + "s" }}>
        <polygon points={points} className="land" style={{ animationDelay: 1 + index * 0.55 + "s" }} />
        <polygon points={points} fill="url(#furrow)" />
        <g transform={"translate(" + x + " " + y + ")"}><g className="pin" style={{ animationDelay: 0.8 + index * 0.55 + "s" }}>
          <circle r="21" /><text textAnchor="middle" dy=".35em">{token}</text></g></g>
      </g>)}
      {["40,60", "190,40", "340,55", "455,70", "55,175", "205,160", "330,150", "450,190", "45,290", "215,300", "440,315"].map(point =>
        <circle key={point} cx={point.split(",")[0]} cy={point.split(",")[1]} r="4" className="stone" />)}
    </svg>
    <figcaption>{caption}</figcaption>
  </figure>;
}
