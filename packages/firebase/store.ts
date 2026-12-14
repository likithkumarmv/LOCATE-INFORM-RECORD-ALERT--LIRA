export type Filter = readonly [field: string, op: "==" | "array-contains", value: string | boolean];
export interface Query { filters?: Filter[]; order?: string; direction?: "asc" | "desc"; after?: readonly [string, string]; limit: number }
export interface Reader {
  get<T>(path: string): Promise<T | undefined>;
  list<T>(path: string, query: Query): Promise<T[]>;
}
export interface Transaction extends Reader {
  put<T extends object>(path: string, value: T): void;
  create<T extends object>(path: string, value: T): void;
  remove(path: string): void;
}
export interface Store extends Reader {
  transaction<T>(callback: (tx: Transaction) => Promise<T>): Promise<T>;
  ready(): Promise<void>;
}
export interface TokenAuth { verify(token: string): Promise<string> }

type Write = () => void;

function checkPath(path: string, kind: "document" | "collection") {
  const parts = path.split("/");
  if (parts.some(part => !part) || parts.length % 2 !== (kind === "collection" ? 1 : 0))
    throw new Error(`Invalid Firestore ${kind} path: ${path}`);
}

export class MemoryStore implements Store {
  private readonly entries = new Map<string, object>();
  private tail: Promise<unknown> = Promise.resolve();

  async get<T>(path: string): Promise<T | undefined> {
    checkPath(path, "document");
    return structuredClone(this.entries.get(path)) as T | undefined;
  }
  async list<T>(path: string, query: Query): Promise<T[]> {
    checkPath(path, "collection");
    const hits: { id: string; row: Record<string, unknown>; key: string }[] = [];
    const cmp = (a: string, b: string) => a === b ? 0 : a < b ? -1 : 1;
    const direction = query.direction === "desc" ? -1 : 1;
    for (const [name, value] of this.entries) {
      const id = name.slice(path.length + 1);
      if (!name.startsWith(path + "/") || id.includes("/")) continue;
      const row = value as Record<string, unknown>;
      if (!query.filters?.every(([field, op, expected]) => {
        const actual = row[field];
        return op === "==" ? actual === expected : Array.isArray(actual) && actual.includes(expected);
      }) && query.filters) continue;
      const key = query.order ? String(row[query.order]) : id;
      if (query.after && direction * (cmp(key, query.after[0]) || cmp(id, query.after[1])) <= 0) continue;
      hits.push({ id, row, key });
    }
    return hits.sort((a, b) => direction * (cmp(a.key, b.key) || cmp(a.id, b.id))).slice(0, query.limit).map(row => structuredClone(row.row) as T);
  }
  transaction<T>(callback: (tx: Transaction) => Promise<T>) {
    const result = this.tail.then(async () => {
      const writes: Write[] = [];
      const creates = new Set<string>();
      const result = await callback({
        get: this.get.bind(this), list: this.list.bind(this),
        put: (path, data) => { checkPath(path, "document"); writes.push(() => this.entries.set(path, structuredClone(data))); },
        create: (path, data) => {
          checkPath(path, "document");
          if (this.entries.has(path) || creates.has(path)) throw new Error("document exists");
          creates.add(path);
          writes.push(() => this.entries.set(path, structuredClone(data)));
        },
        remove: path => { checkPath(path, "document"); writes.push(() => this.entries.delete(path)); },
      });
      for (const write of writes) write();
      return result;
    });
    this.tail = result.catch(() => undefined);
    return result;
  }
  async ready() {}
}

