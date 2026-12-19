import { createHash, randomUUID } from "node:crypto";
import type { TaskQueue } from "../../../packages/domain/ports.js";
import type { Store, Transaction } from "../../../packages/firebase/store.js";

export type Task = Parameters<TaskQueue["enqueue"]>[0];
/** EMULATOR/CI Cloud Tasks: holds tasks until the harness drains the ones that are due. */
export class MemoryTaskQueue implements TaskQueue {
  readonly kind = "FAKE" as const;
  private tasks: Task[] = [];
  async enqueue(task: Task) {
    // One pending ladder task per person is enough; a newer schedule replaces an older one.
    this.tasks = this.tasks.filter(row => !(row.kind === "LADDER" && task.kind === "LADDER" && row.personId === task.personId && row.caseId === task.caseId));
    this.tasks.push(task);
  }
  take(now: string) {
    const due = this.tasks.filter(task => task.at <= now).sort((a, b) => a.at.localeCompare(b.at));
    this.tasks = this.tasks.filter(task => task.at > now);
    return due;
  }
  pending() { return [...this.tasks]; }
}

type Job = Task & { id: string; leaseToken?: string; leaseUntil?: string };
const lease = Symbol("outreach job lease");
type ClaimedTask = Task & { [lease]?: string };
/** The same queue kept in the database, so a restart or a sleeping free host loses no scheduled step. */
export class StoreTaskQueue implements TaskQueue {
  readonly kind = "FAKE" as const;
  constructor(private readonly store: Store) {}
  private id(task: Task) {
    return createHash("sha256").update([task.kind, task.org, task.caseId, task.personId, task.kind === "CALLBACK" ? task.attemptId : ""].join("|")).digest("hex").slice(0, 40);
  }
  async enqueue(task: Task) {
    await this.store.transaction(async tx => this.enqueueInTransaction(tx, task));
  }
  enqueueInTransaction(tx: Transaction, task: Task) {
    const id = this.id(task);
    tx.put("outreachJobs/" + id, { id, ...task });
  }
  private async jobs() {
    const rows: Job[] = [];
    let after: [string, string] | undefined;
    for (;;) {
      const page = await this.store.list<Job>("outreachJobs", { order: "at", limit: 500, ...(after ? { after } : {}) });
      rows.push(...page);
      if (page.length < 500) return rows;
      const last = page[page.length - 1]!;
      after = [last.at, last.id];
    }
  }
  private task(row: Job): Task {
    return { kind: row.kind, org: row.org, caseId: row.caseId, personId: row.personId, at: row.at, ...(row.attemptId ? { attemptId: row.attemptId } : {}) };
  }
  async pending() { return (await this.jobs()).map(row => this.task(row)); }
  /** Leases remain in storage until acknowledged, so a stopped worker can be retried. */
  async take(now: string, scope?: { org: string; caseId: string }) {
    const due = (await this.jobs()).filter(job => job.at <= now && (!job.leaseUntil || job.leaseUntil <= now) &&
      (!scope || (job.kind === "LADDER" && job.org === scope.org && job.caseId === scope.caseId))).slice(0, 25);
    const claimed: Task[] = [];
    for (const candidate of due) {
      const path = "outreachJobs/" + candidate.id;
      const token = randomUUID();
      const row = await this.store.transaction(async tx => {
        const current = await tx.get<Job>(path);
        if (!current || current.at !== candidate.at || current.at > now || (current.leaseUntil && current.leaseUntil > now)) return undefined;
        tx.put(path, { ...current, leaseToken: token, leaseUntil: new Date(Date.parse(now) + 120_000).toISOString() });
        return current;
      });
      if (row) {
        const task: ClaimedTask = this.task(row);
        Object.defineProperty(task, lease, { value: token });
        claimed.push(task);
      }
    }
    return claimed;
  }
  async finish(task: Task, success: boolean) {
    const token = (task as ClaimedTask)[lease];
    if (!token) return;
    const path = "outreachJobs/" + this.id(task);
    await this.store.transaction(async tx => {
      const current = await tx.get<Job>(path);
      if (!current || current.leaseToken !== token) return;
      if (success) tx.remove(path);
      else tx.put(path, { id: current.id, ...this.task(current) });
    });
  }
}
