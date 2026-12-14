/** Deterministic evidence dependency graph. Recompute impacted conclusions whenever an input fingerprint changes. */
export interface EvidenceNode { id: string; kind: "DOCUMENT" | "PARCEL" | "FAMILY" | "FILING" | "VALUATION" | "DECISION"; fingerprint: string; label: string }
export interface DependencyEdge { evidenceId: string; conclusionId: string; reason: string }
export interface ImpactAlert { id: string; severity: "REVIEW" | "BLOCK"; conclusionId: string; changedEvidence: string[]; message: string }
/** Hash only canonical, non-secret structured evidence. Never fingerprint raw identity documents. */
export const evidenceFingerprint = (value: unknown) => createHash("sha256").update(canonical(value)).digest("hex");
import { createHash } from "node:crypto";
import { canonical } from "../statements.js";
export function evidenceImpact(previous: EvidenceNode[], current: EvidenceNode[], dependencies: DependencyEdge[]) {
  const old = new Map(previous.map(node => [node.id, node.fingerprint]));
  const changed = current.filter(node => old.has(node.id) && old.get(node.id) !== node.fingerprint).map(node => node.id);
  const added = current.filter(node => !old.has(node.id)).map(node => node.id);
  const removed = previous.filter(node => !current.some(next => next.id === node.id)).map(node => node.id);
  const affected = new Map<string, string[]>();
  for (const edge of dependencies) if (changed.includes(edge.evidenceId) || removed.includes(edge.evidenceId) || added.includes(edge.evidenceId))
    affected.set(edge.conclusionId, [...(affected.get(edge.conclusionId) ?? []), edge.evidenceId]);
  const alerts: ImpactAlert[] = [...affected].map(([conclusionId, changedEvidence]) => ({ id: "STALE_" + conclusionId, severity: "REVIEW", conclusionId, changedEvidence,
    message: "Recorded evidence changed. Review this conclusion before relying on it." }));
  if (added.length) alerts.push({ id: "NEW_EVIDENCE", severity: "REVIEW", conclusionId: "CASE", changedEvidence: added, message: "New evidence may affect earlier conclusions. Recalculate the case." });
  return { changed, added, removed, alerts, status: alerts.length ? "REVIEW_REQUIRED" as const : "CURRENT" as const };
}
