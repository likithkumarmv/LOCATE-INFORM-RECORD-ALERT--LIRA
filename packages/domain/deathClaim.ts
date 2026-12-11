import type { AliveState, Person } from "../contracts/model.js";

export interface DeathEvidence {
  certificateVerified: boolean;   // a death certificate pointer reviewed by staff
  triedOwnNumber: boolean;        // the person's own number was tried
  triedSpouse: boolean;           // spouse was tried (or recorded as none)
  triedChildren: boolean;         // children were tried (or recorded as none)
}
export interface DeathClaimResult { state: AliveState; missing: ("CERTIFICATE" | "OWN_NUMBER" | "SPOUSE" | "CHILDREN")[]; alertPersons: string[] }

/**
 * L07/A07: a reported death stays REPORTED_DECEASED until the certificate is verified AND the person's own number,
 * spouse and children have all been tried. Every other listed person is alerted that a death was reported.
 */
export function deathClaim(subject: Person, people: Person[], evidence: DeathEvidence): DeathClaimResult {
  const missing: DeathClaimResult["missing"] = [];
  if (!evidence.certificateVerified) missing.push("CERTIFICATE");
  if (!evidence.triedOwnNumber) missing.push("OWN_NUMBER");
  if (!evidence.triedSpouse) missing.push("SPOUSE");
  if (!evidence.triedChildren) missing.push("CHILDREN");
  const alertPersons = people.filter(person => person.id !== subject.id && person.alive.state !== "DEATH_VERIFIED" && !person.dnc).map(person => person.id);
  return { state: missing.length ? "REPORTED_DECEASED" : "DEATH_VERIFIED", missing, alertPersons };
}
