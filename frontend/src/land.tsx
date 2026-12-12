import { useEffect, useRef, useState } from "react";
import { FamilyMap, type Node } from "./family";
import type { Scene } from "./scene";
import { useText } from "./ui";

/** The 3D land with a button floating over each person. Falls back to the flat map where 3D is not possible. */
export function Land({ nodes, center, selected, onSelect, progress, className = "" }: {
  nodes: Node[]; center: string; selected?: string; onSelect: (id: string) => void; progress?: { current: number }; className?: string;
}) {
  const { t } = useText();
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLButtonElement>());
  const [scene, setScene] = useState<Scene | null>(null);
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    let made: Scene | null = null, gone = false;
    // Loaded only when a screen shows the land, so sign-in and forms stay light.
    void import("./scene").then(({ createScene }) => {
      if (gone) return;
      made = createScene(host.current!, {
        progress,
        place: (id, x, y, visible) => {
          const label = labels.current.get(id);
          if (!label) return;
          label.style.transform = "translate(-50%, -100%) translate(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px)";
          label.style.visibility = visible ? "visible" : "hidden";
        },
      });
      setScene(made);
    }).catch(() => setFlat(true));
    return () => { gone = true; made?.dispose(); setScene(null); };
  }, [progress]);

  const shape = JSON.stringify(nodes.map(node => [node.id, node.via, node.tone, node.calling]));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `shape` is what changes the picture.
  useEffect(() => { scene?.setNodes(nodes); }, [scene, shape]);
  const [pointed, setPointed] = useState("");
  useEffect(() => { scene?.setSelected(pointed || selected || ""); }, [scene, selected, pointed]);

  if (flat) return <div className={"land3d flat " + className}><FamilyMap nodes={nodes} center={center} selected={selected} onSelect={onSelect} /></div>;
  return <div className={"land3d " + className} ref={host}>
    {scene && nodes.map(node => <button key={node.id} type="button" className={"tag tag-" + node.tone} aria-pressed={selected === node.id}
      ref={element => { if (element) labels.current.set(node.id, element); else labels.current.delete(node.id); }} onClick={() => onSelect(node.id)}
      onPointerEnter={() => setPointed(node.id)} onPointerLeave={() => setPointed("")} onFocus={() => setPointed(node.id)} onBlur={() => setPointed("")}>
      <b>{node.token}</b><small>{t(node.kin)}</small><span className="sr">{node.status}</span></button>)}
  </div>;
}
