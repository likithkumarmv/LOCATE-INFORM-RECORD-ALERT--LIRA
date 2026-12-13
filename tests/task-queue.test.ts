import assert from "node:assert/strict";
import { test } from "node:test";
import { StoreTaskQueue } from "../apps/api/adapters/tasks.js";
import { MemoryStore } from "../packages/firebase/store.js";

const task = { kind: "LADDER" as const, org: "org", caseId: "case", personId: "person", at: "2026-01-01T00:00:00.000Z" };

test("a claimed job survives a worker crash and can be retried after the lease", async () => {
  const store = new MemoryStore(), queue = new StoreTaskQueue(store);
  await queue.enqueue(task);
  const first = await queue.take(task.at);
  assert.equal(first.length, 1);
  assert.equal((await queue.take(task.at)).length, 0);
  const recovered = await new StoreTaskQueue(store).take("2026-01-01T00:02:01.000Z");
  assert.equal(recovered.length, 1);
  await queue.finish(first[0]!, true);
  assert.equal((await queue.pending()).length, 1, "an expired worker cannot acknowledge a newer lease");
  await queue.finish(recovered[0]!, true);
  assert.equal((await queue.pending()).length, 0);
});

test("a new schedule survives completion or failure of the old claim", async () => {
  const queue = new StoreTaskQueue(new MemoryStore());
  await queue.enqueue(task);
  const [old] = await queue.take(task.at);
  const next = { ...task, at: "2026-01-02T00:00:00.000Z" };
  await queue.enqueue(next);
  await queue.finish(old!, true);
  assert.deepEqual(await queue.pending(), [next]);
});

test("transactional scheduling rolls back with its associated case change", async () => {
  const store = new MemoryStore(), queue = new StoreTaskQueue(store);
  await assert.rejects(store.transaction(async tx => {
    queue.enqueueInTransaction(tx, task);
    throw new Error("abort");
  }));
  assert.deepEqual(await queue.pending(), []);
  await store.transaction(async tx => queue.enqueueInTransaction(tx, task));
  assert.deepEqual(await queue.pending(), [task]);
});

test("later jobs remain discoverable beyond the first page", async () => {
  const queue = new StoreTaskQueue(new MemoryStore());
  for (let i = 0; i < 510; i++) await queue.enqueue({ ...task, personId: String(i).padStart(4, "0") });
  assert.equal((await queue.pending()).length, 510);
});
