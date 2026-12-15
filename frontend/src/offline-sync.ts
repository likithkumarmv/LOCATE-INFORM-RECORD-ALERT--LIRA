import { decryptDraft, encryptDraft, type OfflineEnvelope } from "./offline-envelope";

const paths = ["/documents", "/land-profile"] as const;
export type OfflinePath = typeof paths[number];
export type Draft = { path: OfflinePath; body: Record<string, unknown>; version: number; key: string };

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("lira-encrypted-drafts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function storage<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("drafts", mode);
      const request = run(tx.objectStore("drafts"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function saveOfflineDraft(scope: string, path: OfflinePath, body: Record<string, unknown>, version: number, passphrase: string) {
  if (!paths.includes(path) || !Number.isSafeInteger(version) || version < 1) throw new Error("INVALID_DRAFT");
  const slot = scope + path;
  const draft: Draft = { path, body, version, key: crypto.randomUUID() };
  const encrypted = await encryptDraft(draft, passphrase, slot);
  await storage("readwrite", store => store.add(encrypted, slot));
}

export const offlineSlots = async (scope: string) => {
  const keys = await storage("readonly", store => store.getAllKeys());
  return paths.filter(path => keys.includes(scope + path));
};

export async function readOfflineDraft(scope: string, path: OfflinePath, passphrase: string) {
  const slot = scope + path;
  const encrypted = await storage<OfflineEnvelope | undefined>("readonly", store => store.get(slot));
  if (!encrypted) throw new Error("DRAFT_NOT_FOUND");
  const draft = await decryptDraft(encrypted, passphrase, slot) as Draft;
  if (draft.path !== path || !draft.body || !Number.isSafeInteger(draft.version) || draft.version < 1 ||
    !/^[a-f0-9-]{36}$/.test(draft.key)) throw new Error("INVALID_DRAFT");
  return { draft, encrypted };
}

export async function removeOfflineDraft(scope: string, path: OfflinePath, expected?: OfflineEnvelope) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("drafts", "readwrite");
      const store = tx.objectStore("drafts");
      const slot = scope + path;
      const current = store.get(slot);
      current.onsuccess = () => {
        if (!expected || JSON.stringify(current.result) === JSON.stringify(expected)) store.delete(slot);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
