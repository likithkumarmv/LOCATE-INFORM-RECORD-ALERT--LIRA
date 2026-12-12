import { useRef, useState, type PointerEvent as Pointer } from "react";
import { useText } from "./ui";

/** One person on the map. `tone` colours the node; the status is always written out too. */
export interface Node { id: string; token: string; via?: string; kin: string; status: string; tone: "ok" | "warn" | "bad" | "plain"; calling?: boolean }

const place = (nodes: Node[]) => Object.fromEntries(nodes.map((node, index) => {
  const angle = -Math.PI / 2 + index * 2 * Math.PI / nodes.length + (nodes.length === 2 ? Math.PI / 2 : 0);
  const reach = node.via ? 43 : nodes.length > 7 && index % 2 ? 42 : 34;
  return [node.id, { x: 50 + Math.cos(angle) * reach, y: 50 + Math.sin(angle) * reach }];
}));

/** The family around its land: drag people about, press one to see where they stand. */
export function FamilyMap({ nodes, center, selected, onSelect }: { nodes: Node[]; center: string; selected?: string; onSelect: (id: string) => void }) {
  const { t } = useText();
  const box = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState<Record<string, { x: number; y: number }>>({});
  const drag = useRef<{ id: string; x: number; y: number; far: boolean } | null>(null);
  const spots = place(nodes);
  const at = (id: string) => moved[id] ?? spots[id] ?? { x: 50, y: 50 };
  const clamp = (value: number) => Math.max(8, Math.min(92, value));
  const move = (event: Pointer) => {
    const held = drag.current;
    if (!held) return;
    if (!held.far && Math.hypot(event.clientX - held.x, event.clientY - held.y) < 6) return;
    held.far = true;
    const size = box.current!.getBoundingClientRect();
    setMoved(current => ({ ...current, [held.id]: { x: clamp((event.clientX - size.left) / size.width * 100), y: clamp((event.clientY - size.top) / size.height * 100) } }));
  };
  return <div className="map" ref={box} onPointerMove={move} onPointerUp={() => { setTimeout(() => { drag.current = null; }); }}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <circle className="orbit" cx="50" cy="50" r="34" /><circle className="orbit" cx="50" cy="50" r="43" />
      {nodes.map(node => {
        const from = (node.via && nodes.find(other => other.token === node.via)?.id) || "";
        const start = from ? at(from) : { x: 50, y: 50 }, end = at(node.id);
        return <line key={node.id} className={"link link-" + node.tone + (node.calling ? " link-calling" : "") + (selected === node.id ? " link-on" : "")} x1={start.x} y1={start.y} x2={end.x} y2={end.y} />;
      })}
    </svg>
    <div className="land"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M3 7l7-3 11 3-1 11-9 3-8-3zM10 4l1 17M3 12l17 1" /></svg><span>{center}</span></div>
    {nodes.map((node, index) => <button key={node.id} type="button" className={"dot dot-" + node.tone + (node.calling ? " dot-calling" : "")} aria-pressed={selected === node.id}
      style={{ left: at(node.id).x + "%", top: at(node.id).y + "%", animationDelay: index * 90 + "ms" }}
      onPointerDown={event => { drag.current = { id: node.id, x: event.clientX, y: event.clientY, far: false }; event.currentTarget.setPointerCapture(event.pointerId); }}
      onClick={() => { if (!drag.current?.far) onSelect(node.id); }}>
      <b>{node.token}</b><small>{t(node.kin)}</small><span className="sr">{node.status}</span></button>)}
  </div>;
}
