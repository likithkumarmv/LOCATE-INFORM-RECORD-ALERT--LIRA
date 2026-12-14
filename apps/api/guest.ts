/**
 * The village accountant, surveyor, advocate and bank each hold one piece of the picture. A link lets one of them see the
 * file without names or numbers and answer. An answer is information only: it never lifts a block or confirms an heir.
 */
import { randomBytes } from "node:crypto";
import { block, hidden } from "../../packages/contracts/errors.js";
import type { Role } from "../../packages/contracts/model.js";
import { officeSteps, papers } from "../../packages/domain/v2/filing.js";
import { casePath, Core, type Scope, type WriteInput } from "./core.js";
import { clean } from "./field.js";
import type { Files } from "./files.js";
import type { Upgrades } from "./upgrades.js";

export const guestRoles = ["BANK", "ADVOCATE", "VILLAGE_ACCOUNTANT", "SURVEYOR", "TALUK_OFFICE", "DOCUMENT_WRITER", "APPRAISER"] as const;
export const guestAnswers = ["GUEST_ACCEPTS", "GUEST_NEEDS_MORE", "GUEST_CANNOT"] as const;
export const askable = [...papers, ...officeSteps, "encumbrance", "treeAttestation"] as const;
type GuestRole = typeof guestRoles[number];
interface Link { id: string; org: string; caseId: string; uid: string; role: GuestRole; createdAt: string; expiresAt: string; revokedAt?: string; replies: number }
export interface GuestReply { answer: typeof guestAnswers[number]; needs: string[]; note: string; highestInr?: number }

const staff: Role[] = ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"];
const days = 7, repliesPerLink = 5;

export class Guests {
  constructor(readonly core: Core, private readonly upgrades: Upgrades, private readonly files: Files) {}

  private mirror(org: string, caseId: string, id: string) { return casePath(org, caseId) + "/guestLinks/" + id; }

  async create(scope: Scope, request: WriteInput, role: GuestRole) {
    return this.core.write(scope, request, { roles: staff, match: true, open: true, case: scope.id }, async ctx => {
      const token = randomBytes(16).toString("hex");
      const link: Link = { id: token, org: ctx.org, caseId: scope.id, uid: ctx.member.uid, role, createdAt: ctx.now,
        expiresAt: new Date(Date.parse(ctx.now) + days * 86_400_000).toISOString(), replies: 0 };
      ctx.tx.put("guestLinks/" + token, link);
      ctx.tx.put(this.mirror(ctx.org, scope.id, token), link);
      this.core.audit(ctx, "GUEST_LINK_MADE", token.slice(0, 8));
      return { id: token, status: "GUEST_LINK_MADE", version: ctx.record!.version };
    });
  }

  async revoke(scope: Scope, request: WriteInput, token: string) {
    return this.core.write(scope, request, { roles: staff, match: true, case: scope.id }, async ctx => {
      const link = await ctx.tx.get<Link>(this.mirror(ctx.org, scope.id, token));
      if (!link) throw hidden();
      const ended = { ...link, revokedAt: ctx.now };
      ctx.tx.put("guestLinks/" + token, ended);
      ctx.tx.put(this.mirror(ctx.org, scope.id, token), ended);
      return { id: token, status: "GUEST_LINK_ENDED", version: ctx.record!.version };
    });
  }

  async list(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => ({ checkedAt: now,
      links: (await reader.list<Link>(casePath(scope.org, scope.id) + "/guestLinks", { limit: 40 })).map(link => ({ token: link.id, role: link.role, createdAt: link.createdAt,
        open: !link.revokedAt && link.expiresAt > now })),
      replies: await reader.list<GuestReply & { id: string; role: string; at: string }>(casePath(scope.org, scope.id) + "/guestReplies", { limit: 100 }) }), staff);
  }

  private async live(token: string) {
    const link = /^[0-9a-f]{32}$/.test(token) ? await this.core.store.get<Link>("guestLinks/" + token) : undefined;
    if (!link || link.revokedAt || link.expiresAt <= this.core.clock()) throw hidden();
    return link;
  }

  /** What the holder of a link sees: codes and counts. No name, number, person code or internal id. */
  async open(token: string) {
    const link = await this.live(token);
    const scope = { org: link.org, uid: link.uid, id: link.caseId };
    return this.core.read(scope, async (row, reader, now) => {
      const current = await reader.get<Link>("guestLinks/" + token);
      if (!current || current.revokedAt || current.expiresAt <= now || current.org !== link.org || current.caseId !== link.caseId || current.uid !== link.uid || current.role !== link.role) throw hidden();
      const view = await this.upgrades.viewIn(scope, row, reader, now);
      const state = await this.files.state(reader, link.org, link.caseId);
      const count = (...statuses: string[]) => state.people.filter(person => statuses.includes(person.contactStatus)).length;
      const result = view.result;
      return {
        role: link.role, expiresAt: link.expiresAt, checkedAt: view.checkedAt, parcel: view.parcel, readiness: state.result.state,
        open: [...new Set(state.result.reasons.map(reason => reason.split(":").slice(0, 2).filter(part => !/^H\d+$/.test(part)).at(-1)!))],
        frozen: state.freezes.some(freeze => !freeze.liftedAt),
        heirs: { total: state.people.length, confirmed: count("HEARD_CONFIRMED"), objecting: count("HEARD_DISPUTED", "OBJECTION_PENDING") },
        papers: view.checklist.papers, office: view.checklist.office, exceptions: view.exceptions, limits: view.limits, disclaimer: view.disclaimer,
        ...(link.role === "DOCUMENT_WRITER" || link.role === "TALUK_OFFICE" ? { partition: view.partition } : {}),
        // The appraiser is asked to check the figure, so sees the rate, the sales and the range, never a loan amount.
        ...(link.role === "APPRAISER" ? { ratePerAcreInr: view.price?.guidancePerAcreInr ?? null, valuationAbstention: view.valuationAbstention, evidence: view.evidence, sales: view.price?.sales ?? [],
          range: result && !result.hardBlock ? { lowInr: result.distressLowInr, highInr: result.adjustedHighInr } : null } : {}),
        ...(link.role === "ADVOCATE" ? { law: view.jurisdiction.law, stateName: view.jurisdiction.name, cautions: view.gates.warnings } : { extent: view.reconciliation }),
        // An outsider sees no rupee figure from a file that still has something open.
        ...(link.role === "BANK" ? { valuationAbstention: view.valuationAbstention, figures: result && !result.hardBlock && state.result.state !== "COMPLETE" ? { withheld: true } : result ? { hardBlock: result.hardBlock, lowInr: result.distressLowInr, midInr: result.realizableMidInr, highInr: result.adjustedHighInr,
          safeLoanInr: result.safeLoanCeilingInr, confidence: result.confidenceScore, confidenceBand: result.confidenceBand, verdict: result.lenderVerdict } : null,
          ...(state.result.state === "COMPLETE" && !result?.hardBlock ? { evidence: view.evidence, sales: view.price?.sales ?? [], guidanceSource: view.price?.guidanceSource ?? null } : {}) } : {}),
      };
    }, staff);
  }

  async reply(token: string, input: GuestReply) {
    await this.live(token);
    return this.core.store.transaction(async tx => {
      const link = await tx.get<Link>("guestLinks/" + token);
      if (!link || link.revokedAt || link.expiresAt <= this.core.clock()) throw hidden();
      const scope = { org: link.org, uid: link.uid, id: link.caseId };
      const member = await this.core.member(tx, scope, staff);
      await this.core.scoped(tx, scope, member);
      if (link.replies >= repliesPerLink) throw block("GUEST_LINK_FULL");
      const id = this.core.ids();
      tx.create(casePath(link.org, link.caseId) + "/guestReplies/" + id, { id, role: link.role, answer: input.answer, needs: input.needs, note: clean(input.note), ...(link.role === "APPRAISER" && input.highestInr ? { highestInr: input.highestInr } : {}), at: this.core.clock() });
      tx.put("guestLinks/" + token, { ...link, replies: link.replies + 1 });
      return { ok: true };
    });
  }
}
