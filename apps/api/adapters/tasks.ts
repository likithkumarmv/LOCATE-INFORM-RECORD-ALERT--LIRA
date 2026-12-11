import type { TaskQueue } from "../../../packages/domain/ports.js";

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
