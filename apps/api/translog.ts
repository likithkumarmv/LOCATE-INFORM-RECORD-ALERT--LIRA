import { block, hidden, LiRAError } from "../../packages/contracts/errors.js";
import type { LeafKind, LogLeaf, TreeHead, WitnessReceipt } from "../../packages/contracts/model.js";
import type { LogSigner } from "../../packages/domain/ports.js";
import { inclusionProof, leafHash, rootHash } from "../../packages/domain/translog.js";
import type { Reader, Transaction } from "../../packages/firebase/store.js";
import { Core, orgPath, type Identity, type WriteInput } from "./core.js";

const pad = (index: number) => String(index).padStart(12, "0");
const headMessage = (org: string, head: Pick<TreeHead, "size" | "rootHash" | "at">) => ["lira-tree-head-v1", org, head.size, head.rootHash, head.at].join("\n");
// shortcut: proofs recompute from every leaf; fine for pilot volumes, store subtree hashes past ~100k leaves.
const maxLeaves = 100_000;

/** M4: append-only transparency log (R06). Leaves are created, never updated; heads are signed and witnessed. */
export class TransLog {
  constructor(readonly core: Core, private readonly signer: LogSigner) {}

  /** Appends inside the caller's transaction, so the leaf exists exactly when the record it covers does. */
  async append(tx: Transaction, org: string, kind: LeafKind, caseIdHash: string, content: string, now: string) {
    const statePath = orgPath(org) + "/logState/current";
    const state = await tx.get<{ size: number }>(statePath);
    const index = state?.size ?? 0;
    const leaf: LogLeaf = { index, leafHash: leafHash(content), kind, caseIdHash, at: now };
    tx.create(orgPath(org) + "/logLeaves/" + pad(index), { id: pad(index), ...leaf });
    tx.put(statePath, { id: "current", size: index + 1 });
    return leaf;
  }

  private async leaves(reader: Reader, org: string, size?: number) {
    const rows = await reader.list<LogLeaf>(orgPath(org) + "/logLeaves", { limit: size ?? maxLeaves });
    return rows.map(row => row.leafHash);
  }

  private async seal(tx: Transaction, org: string, now: string) {
    const leaves = await this.leaves(tx, org);
    if (!leaves.length) throw block("LOG_EMPTY");
    const head = { size: leaves.length, rootHash: rootHash(leaves), at: now };
    const signed: TreeHead = { ...head, kmsKeyVersion: this.signer.keyVersion, signature: await this.signer.sign(headMessage(org, head)) };
    tx.put(orgPath(org) + "/logHeads/" + pad(head.size), { id: pad(head.size), ...signed });
    return head.size;
  }

  /** Staff path: an ADMIN signs the current head. */
  async signHead(identity: Identity, request: WriteInput) {
    return this.core.write(identity, request, { roles: ["ADMIN"] }, async ctx => {
      const size = await this.seal(ctx.tx, ctx.org, ctx.now);
      this.core.audit(ctx, "TREE_HEAD_SIGNED", String(size));
      return { id: pad(size), status: "TREE_HEAD_SIGNED", count: size };
    });
  }

  /** Daily job (Cloud Scheduler 23:55 IST, authenticated by the webhook secret). An empty log is not an error for the scheduler. */
  async signHeadJob(org: string) {
    return this.core.store.transaction(async tx => {
      try { return { ok: true, size: await this.seal(tx, org, this.core.clock()) }; }
      catch (error) { if (error instanceof LiRAError && error.code === "LOG_EMPTY") return { ok: true, size: 0 }; throw error; }
    });
  }

  async latest(org: string) {
    const rows = await this.core.store.list<TreeHead & { id: string }>(orgPath(org) + "/logHeads", { direction: "desc", limit: 1 });
    if (!rows[0]) throw hidden();
    const head = rows[0];
    return { size: head.size, rootHash: head.rootHash, at: head.at, kmsKeyVersion: head.kmsKeyVersion, signature: head.signature, publicKey: this.signer.publicKeyPem() };
  }
  async head(org: string, size: number) {
    const row = await this.core.store.get<TreeHead>(orgPath(org) + "/logHeads/" + pad(size));
    if (!row) throw hidden();
    return { size: row.size, rootHash: row.rootHash, at: row.at, kmsKeyVersion: row.kmsKeyVersion, signature: row.signature, publicKey: this.signer.publicKeyPem() };
  }

  async proof(org: string, index: number, size: number) {
    const leaves = await this.leaves(this.core.store, org, size);
    if (size > leaves.length || index >= size) throw hidden();
    return { index, size, leafHash: leaves[index]!, rootHash: rootHash(leaves.slice(0, size)), proof: inclusionProof(index, leaves.slice(0, size)) };
  }

  /** A witness reports the head it observed (R06). A mismatch opens an incident (T60). */
  async witness(identity: Identity, request: WriteInput, input: { witness: string; size: number; rootHash: string }) {
    return this.core.write(identity, request, { roles: ["WITNESS"] }, async ctx => {
      const ours = await ctx.tx.get<TreeHead>(orgPath(ctx.org) + "/logHeads/" + pad(input.size));
      if (!ours) throw hidden();
      const ok = ours.rootHash === input.rootHash;
      const receipt: WitnessReceipt = { treeSize: input.size, witness: input.witness, at: ctx.now, ok, ...(ok ? {} : { detail: "ROOT_MISMATCH" }) };
      const id = pad(input.size) + "_" + input.witness;
      ctx.tx.put(orgPath(ctx.org) + "/logWitness/" + id, { id, ...receipt });
      if (!ok) {
        const incident = this.core.ids();
        ctx.tx.create(orgPath(ctx.org) + "/incidents/" + incident, { id: incident, kind: "LOG_WITNESS_MISMATCH", treeSize: input.size, witness: input.witness, at: ctx.now, state: "OPEN" });
      }
      this.core.audit(ctx, ok ? "WITNESS_AGREED" : "WITNESS_MISMATCH", input.witness);
      return { id, status: ok ? "WITNESS_AGREED" : "WITNESS_MISMATCH" };
    });
  }
}
export { headMessage };
