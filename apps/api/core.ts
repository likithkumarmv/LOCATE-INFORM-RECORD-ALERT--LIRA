import { randomUUID } from "node:crypto";
import { block, conflict, deny, hidden, LiRAError } from "../../packages/contracts/errors.js";
import type { CaseRecord, Help, Member, Pack, Role, Stage } from "../../packages/contracts/model.js";
import { packCurrent, stageFor } from "../../packages/domain/policy.js";
import type { Filter, Reader, Store, Transaction } from "../../packages/firebase/store.js";
import { demoHelp } from "../../packs/karnataka.js";
import { realData, type Config } from "./config.js";
import { Cursor, digest, withoutStorage } from "./integrity.js";

export const caseRoles: Role[] = ["OPERATOR", "REVIEWER"];
/** Central staff work across cases without assignment; each route still lists the roles it admits. */
export const centralRoles: Role[] = ["CENTRAL_REVIEWER", "SAFETY_LEAD", "DLSA_PARTNER"];
export const orgPath = (org: string) => "orgs/" + org;
export const casePath = (org: string, id: string) => orgPath(org) + "/cases/" + id;
export const packPath = (org: string, locality: string) => orgPath(org) + "/packs/" + locality;
export const etag = (version: number) => '"v' + version + '"';
export type Identity = { org: string; uid: string };
export type Scope = Identity & { id: string };
export type PageInput = { limit?: number; cursor?: string };
export interface WriteInput { route: string; key: string; payload: unknown; ifMatch?: string }
export interface Receipt {
  id: string; status: string; version?: number; revision?: number; digest?: string; approvalId?: string;
  receiptKey?: string; count?: number;
}
export interface Context {
  member: Member; org: string; id?: string; base: string; now: string; tx: Transaction; record?: CaseRecord;
}
export interface Audit { id: string; kind: string; actor: string; occurredAt: string; caseId?: string; target?: string }
export interface WriteOptions {
  case?: string; roles: Role[]; assigned?: boolean; open?: boolean; match?: boolean;
  targetCase?: (reader: Reader) => Promise<string>;
}

export class Core {
  readonly cursor: Cursor;
  constructor(readonly config: Config, readonly store: Store,
    readonly clock: () => string = () => new Date().toISOString(), readonly ids: () => string = randomUUID) {
    this.cursor = new Cursor(config.cursorSecret);
  }

  /** A public form may only write into an organisation this desk actually runs. */
  async served(org: string) {
    if (!(await this.store.list(orgPath(org) + "/packs", { limit: 1 })).length) throw hidden();
  }

  async member(reader: Reader, identity: Identity, roles?: Role[]) {
    if (this.config.desk && (this.config.desk.orgId !== identity.org || this.config.desk.validUntil < this.clock().slice(0, 10))) throw hidden();
    const row = await reader.get<Member>(orgPath(identity.org) + "/members/" + identity.uid);
    if (!row?.active || row.uid !== identity.uid) throw hidden();
    if (roles && !roles.includes(row.role)) throw deny();
    return withoutStorage(row);
  }

  async scoped(reader: Reader, scope: Scope, member: Member, assigned = true) {
    const row = await reader.get<CaseRecord>(casePath(scope.org, scope.id));
    if (!row || (assigned && !centralRoles.includes(member.role) && !row.assigned.includes(member.uid))) throw hidden();
    if (row.stage === "WITHDRAWN" && assigned) throw hidden();
    return withoutStorage(row);
  }

  openCase(record: CaseRecord) {
    if (record.stage === "CLOSED" || record.stage === "WITHDRAWN") throw block("CASE_NOT_OPEN");
  }

  assertVersion(record: CaseRecord, value: string | undefined) {
    if (!value) throw new LiRAError(428, "PRECONDITION_REQUIRED");
    if (value !== etag(record.version)) throw new LiRAError(412, "REVISION_CONFLICT");
  }

  async pack(reader: Reader, org: string, locality: string, now: string) {
    const path = packPath(org, locality);
    const pivot = await reader.get<{ version: string }>(path);
    if (!pivot) return undefined;
    const pack = await reader.get<Pack>(path + "/versions/" + pivot.version);
    if (!packCurrent(pack, now) || pack.locality !== locality || pack.version !== pivot.version) return undefined;
    if (realData(this.config.mode)) {
      if (pack.synthetic || !pack.version.startsWith(this.config.desk!.packDiscriminator)) return undefined;
    } else if (!pack.synthetic) return undefined;
    return withoutStorage(pack);
  }

  help(): Help {
    return this.config.desk?.publicHelp ?? demoHelp;
  }

  async write(identity: Identity, request: WriteInput, options: WriteOptions, run: (ctx: Context) => Promise<Receipt>) {
    const now = this.clock();
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{7,95}$/.test(request.key)) throw new LiRAError(400, "IDEMPOTENCY_KEY_REQUIRED");
    const base = orgPath(identity.org);
    const key = base + "/idempotency/" + digest([identity.uid, request.route, options.case ?? "", request.key]);
    const hash = digest(request.payload);
    return this.store.transaction(async tx => {
      const member = await this.member(tx, identity, options.roles);
      const record = options.case ? await this.scoped(tx, { ...identity, id: options.case }, member, options.assigned !== false) : undefined;
      const targetCase = options.targetCase ? await options.targetCase(tx) : options.case;
      const previous = await tx.get<{ digest: string; actorRole: Role; result: Receipt }>(key);
      if (previous) {
        if (previous.actorRole !== member.role) throw deny();
        if (previous.digest !== hash) throw conflict("IDEMPOTENCY_MISMATCH");
        if (!record && previous.result.status === "DRAFT") await this.scoped(tx, { ...identity, id: previous.result.id }, member);
        return previous.result;
      }
      if (record && options.open) this.openCase(record);
      if (record && options.match) this.assertVersion(record, request.ifMatch);
      const result = await run({ tx, member, base, org: identity.org, id: options.case, record, now });
      tx.create(key, { id: key.split("/").at(-1)!, ...(targetCase || result.status === "DRAFT" ? { caseId: targetCase ?? result.id } : {}),
        digest: hash, actorRole: member.role, result, createdAt: now });
      return result;
    });
  }

  async read<T>(scope: Scope, run: (row: CaseRecord, reader: Reader, now: string, member: Member) => Promise<T>, roles = caseRoles) {
    return this.store.transaction(async tx => {
      const member = await this.member(tx, scope, roles);
      return run(await this.scoped(tx, scope, member), tx, this.clock(), member);
    });
  }

  audit(ctx: Context, kind: string, target?: string) {
    const id = this.ids();
    ctx.tx.create(ctx.base + "/audit/" + id, { id, kind, actor: ctx.member.uid, occurredAt: ctx.now,
      ...(ctx.id ? { caseId: ctx.id } : {}), ...(target ? { target } : {}) } satisfies Audit);
  }

  revise(ctx: Context, previous: CaseRecord, material: CaseRecord["material"], pack: Pack | undefined, stage?: Stage) {
    const record = { ...previous, material, version: previous.version + 1, revision: previous.revision + 1,
      updatedAt: ctx.now, stage: stage ?? stageFor(material, pack, ctx.now) };
    this.saveRevision(ctx, record);
    return record;
  }

  saveRevision(ctx: Context, record: CaseRecord, create = false) {
    const path = casePath(ctx.org, record.id);
    const serialized = JSON.stringify(record.material);
    if (Buffer.byteLength(serialized) > 180_000) throw block("CASE_MATERIAL_LIMIT");
    if (create) ctx.tx.create(path, record);
    else ctx.tx.put(path, record);
    ctx.tx.create(path + "/revisions/" + record.revision, { id: String(record.revision),
      revision: record.revision, version: record.version, stage: record.stage,
      digest: digest(record.material), snapshot: record.material, createdAt: ctx.now });
  }

  async page<T extends { id: string }>(reader: Reader, path: string, input: PageInput, scope: string, now: string,
    filters?: Filter[], order?: string, compareKey: (row: T) => string = row => row.id) {
    const limit = input.limit ?? 20;
    if (limit < 1 || limit > 50) throw new LiRAError(400, "INVALID_PAGE_LIMIT");
    const records = await reader.list<T>(path, { filters, order, limit: limit + 1, after: this.cursor.decode(input.cursor, scope, now) });
    const rows = records.slice(0, limit);
    const last = rows.at(-1);
    return {
      rows: rows.map(withoutStorage), readyAt: now,
      cursor: last && records.length > limit ? this.cursor.encode(scope, [compareKey(last), last.id], now) : null,
    };
  }
}
export function receipt(row: CaseRecord, status = row.stage as string): Receipt {
  return { id: row.id, status, version: row.version, revision: row.revision };
}
export function pathFor(ctx: Context) { return casePath(ctx.org, ctx.record!.id); }

