import { Type as T, type Static } from "@sinclair/typebox";
import type { Role } from "../../packages/contracts/model.js";
import { guardText } from "./adapters/ocr.js";
import { Core, orgPath, type Identity, type WriteInput } from "./core.js";

/** The problem statement's six field questions and "following the money". Answers only: no names or numbers. */
const pick = <const Z extends readonly string[]>(values: Z) => T.Optional(T.Union(values.map(value => T.Literal(value))) as unknown as import("@sinclair/typebox").TUnsafe<Z[number]>);
const count = (max: number) => T.Optional(T.Integer({ minimum: 0, maximum: max }));
const words = T.Optional(T.String({ maxLength: 300 }));
export const fieldNote = T.Object({
  village: T.String({ minLength: 1, maxLength: 80 }),
  source: T.Union([T.Literal("FAMILY"), T.Literal("BANK_STAFF"), T.Literal("VILLAGE_ACCOUNTANT"), T.Literal("DOCUMENT_WRITER"), T.Literal("ADVOCATE")]),
  familiesAsked: count(10_000), familiesInDeadName: count(10_000),
  stoppedBy: pick(["NO_DEATH_PAPER", "FAMILY_DISAGREES", "HEIR_AWAY", "COST", "DISTANCE", "DID_NOT_KNOW", "UNLINKED_ID", "INFORMAL_PARTITION", "OTHER_REASON"] as const),
  institution: pick(["PUBLIC_BANK", "REGIONAL_RURAL_BANK", "COOPERATIVE_BANK", "RURAL_NBFC", "OTHER"] as const),
  bankAsks: words, bankRefusal: words,
  worthDecidedBy: pick(["NEIGHBOURS", "BROKER", "GOVT_RATE", "DOCUMENT_WRITER", "OTHER_REASON"] as const),
  mismatch: pick(["NAMES", "EXTENTS", "BOUNDARIES"] as const),
  disputeSettledBy: pick(["ELDERS", "SURVEY_OFFICE", "MEDIATION", "LOK_ADALAT", "REVENUE_COURT", "CIVIL_COURT", "UNSETTLED"] as const), disputeMonths: count(1200),
  spentInr: count(10_000_000), spentDays: count(3650), paidToReadRecordInr: count(100_000), officeVisits: count(10000), lostWagesInr: count(10_000_000),
}, { additionalProperties: false });
type Note = Static<typeof fieldNote>;
export const clean = (text: string) => guardText(text).replace(/(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, "[number removed]");
const roles: Role[] = ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"];

const tally = (rows: Note[], key: keyof Note) => rows.reduce<Record<string, number>>((all, row) => row[key] === undefined ? all : { ...all, [String(row[key])]: (all[String(row[key])] ?? 0) + 1 }, {});
const median = (rows: Note[], key: keyof Note) => {
  const values = rows.map(row => row[key]).filter((value): value is number => typeof value === "number").sort((a, b) => a - b);
  return values.length ? (values[Math.floor((values.length - 1) / 2)]! + values[Math.floor(values.length / 2)]!) / 2 : null;
};
export function summarise(rows: Note[]) {
  const sum = (key: keyof Note) => rows.reduce((total, row) => total + (typeof row[key] === "number" ? row[key] as number : 0), 0);
  return { visits: rows.length, villages: new Set(rows.map(row => row.village.trim().toLowerCase())).size, familiesAsked: sum("familiesAsked"), familiesInDeadName: sum("familiesInDeadName"),
    stoppedBy: tally(rows, "stoppedBy"), institution: tally(rows, "institution"), worthDecidedBy: tally(rows, "worthDecidedBy"), mismatch: tally(rows, "mismatch"), disputeSettledBy: tally(rows, "disputeSettledBy"),
    medianDisputeMonths: median(rows, "disputeMonths"), medianSpentInr: median(rows, "spentInr"), medianSpentDays: median(rows, "spentDays"), medianPaidToReadInr: median(rows, "paidToReadRecordInr"),
    medianOfficeVisits: median(rows, "officeVisits"), medianLostWagesInr: median(rows, "lostWagesInr"),
    bankAsks: rows.flatMap(row => row.bankAsks ? [row.bankAsks] : []).slice(-20), bankRefusals: rows.flatMap(row => row.bankRefusal ? [row.bankRefusal] : []).slice(-20) };
}

export const feedbackInput = T.Object({ org: T.String({ pattern: "^[A-Za-z0-9_-]{1,64}$" }), page: T.Union([T.Literal("learn"), T.Literal("myland")]),
  understood: T.Union([T.Literal("YES"), T.Literal("PARTLY"), T.Literal("NO")]), who: T.Union([T.Literal("FAMILY"), T.Literal("BANK_STAFF"), T.Literal("VILLAGE_ACCOUNTANT"), T.Literal("OTHER_REASON")]) }, { additionalProperties: false });
type Feedback = Static<typeof feedbackInput>;
/** What readers said about understanding the pages. */
export const understood = (rows: Feedback[]) => ({ answers: rows.length, yes: rows.filter(row => row.understood === "YES").length, partly: rows.filter(row => row.understood === "PARTLY").length,
  families: rows.filter(row => row.who === "FAMILY").length });

export class Field {
  async feedback(input: Feedback) {
    const { org, ...answer } = input;
    await this.core.served(org);
    await this.core.store.transaction(async tx => { const id = this.core.ids(); tx.create(orgPath(org) + "/feedback/" + id, { id, ...answer, at: this.core.clock() }); });
    return { ok: true };
  }
  constructor(readonly core: Core) {}
  async add(identity: Identity, request: WriteInput, input: Note) {
    return this.core.write(identity, request, { roles }, async ctx => {
      const id = this.core.ids();
      ctx.tx.create(orgPath(ctx.org) + "/fieldNotes/" + id, { id, ...input, village: clean(input.village), ...(input.bankAsks ? { bankAsks: clean(input.bankAsks) } : {}), ...(input.bankRefusal ? { bankRefusal: clean(input.bankRefusal) } : {}), at: ctx.now });
      this.core.audit(ctx, "FIELD_NOTE_ADDED", id);
      return { id, status: "FIELD_NOTE_SAVED" };
    });
  }
  async summary(identity: Identity) {
    return this.core.store.transaction(async tx => {
      await this.core.member(tx, identity, roles);
      return { ...summarise(await tx.list<Note>(orgPath(identity.org) + "/fieldNotes", { limit: 500 })), readers: understood(await tx.list<Feedback>(orgPath(identity.org) + "/feedback", { limit: 500 })) };
    });
  }
}
