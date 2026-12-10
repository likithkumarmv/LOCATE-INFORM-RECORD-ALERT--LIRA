import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldPath, FieldValue, getFirestore, type Firestore, type Transaction as FirebaseTx } from "firebase-admin/firestore";
import type { Query, Store, TokenAuth, Transaction } from "./store.js";
import { LiRAError } from "../contracts/errors.js";

export function firebaseServices(projectId: string, emulator: boolean) {
  const app = initializeApp({ projectId, ...(emulator ? {} : { credential: applicationDefault() }) });
  const auth = getAuth(app);
  const tokenAuth: TokenAuth = {
    async verify(token) {
      try {
        const claims = await auth.verifyIdToken(token, true);
        if (claims.email_verified !== true || claims.firebase.sign_in_provider !== "password" ||
          claims.aud !== projectId || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(claims.uid)) throw new Error("invalid claims");
        return claims.uid;
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === "auth/internal-error" || code === "app/network-error" || code === "auth/network-request-failed") {
          throw new LiRAError(503, "AUTHORITY_UNAVAILABLE");
        }
        throw new LiRAError(401, "UNAUTHENTICATED");
      }
    },
  };
  return { app, auth, store: new FirestoreStore(getFirestore(app)), tokenAuth };
}

export class FirestoreStore implements Store {
  constructor(readonly db: Firestore) {}

  private reader(native?: FirebaseTx) {
    return {
      get: async <T>(path: string) => {
        const ref = this.db.doc(path);
        return (native ? await native.get(ref) : await ref.get()).data() as T | undefined;
      },
      list: async <T>(path: string, options: Query) => {
        let query: FirebaseFirestore.Query = this.db.collection(path);
        for (const [field, op, value] of options.filters ?? []) query = query.where(field, op, value);
        if (options.order) query = query.orderBy(options.order, options.direction);
        query = query.orderBy(FieldPath.documentId(), options.direction);
        if (options.after) query = options.order ? query.startAfter(...options.after) : query.startAfter(options.after[1]);
        query = query.limit(options.limit);
        const rows = native ? await native.get(query) : await query.get();
        return rows.docs.map(doc => doc.data() as T);
      },
    };
  }
  get<T>(path: string) { return this.reader().get<T>(path); }
  list<T>(path: string, options: Query) { return this.reader().list<T>(path, options); }
  transaction<T>(callback: (tx: Transaction) => Promise<T>) {
    return this.db.runTransaction(async native => {
      const writes: (() => void)[] = [];
      const decorate = (value: object) => ({ ...value, schemaVersion: 1, storedAt: FieldValue.serverTimestamp() });
      const result = await callback({
        ...this.reader(native),
        put: (path, value) => { writes.push(() => native.set(this.db.doc(path), decorate(value))); },
        create: (path, value) => { writes.push(() => native.create(this.db.doc(path), decorate(value))); },
        remove: path => { writes.push(() => native.delete(this.db.doc(path))); },
      });
      for (const write of writes) write();
      return result;
    }, { maxAttempts: 5 });
  }
  async ready() { await this.db.doc("_health/ready").get(); }
}

