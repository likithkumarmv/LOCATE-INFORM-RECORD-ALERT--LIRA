import { createHash } from "node:crypto";
import type { TaskQueue } from "../../../packages/domain/ports.js";
import type { Store } from "../../../packages/firebase/store.js";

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

type Job = Task & { id: string };
/** The same queue kept in the database, so a restart or a sleeping free host loses no scheduled step. */
export class StoreTaskQueue implements TaskQueue {
  readonly kind = "FAKE" as const;
  constructor(private readonly store: Store) {}
  private id(task: Task) {
    return createHash("sha256").update([task.kind, task.org, task.caseId, task.personId, task.kind === "CALLBACK" ? task.attemptId : ""].join("|")).digest("hex").slice(0, 40);
  }
  async enqueue(task: Task) {
    const id = this.id(task);
    await this.store.transaction(async tx => tx.put("outreachJobs/" + id, { id, ...task }));
  }
  async pending() { return (await this.store.list<Job>("outreachJobs", { limit: 500 })).map(row => { const task: Partial<Job> = { ...row }; delete task.id; return task as Task; }); }
  /** Claims what is due: each job is removed as it is handed out, so two ticks cannot both run it. */
  async take(now: string) {
    const due = (await this.pending()).filter(task => task.at <= now).sort((a, b) => a.at.localeCompare(b.at));
    const claimed: Task[] = [];
    for (const task of due) {
      const path = "outreachJobs/" + this.id(task);
      if (await this.store.transaction(async tx => { if (!await tx.get(path)) return false; tx.remove(path); return true; })) claimed.push(task);
    }
    return claimed;
  }
}
