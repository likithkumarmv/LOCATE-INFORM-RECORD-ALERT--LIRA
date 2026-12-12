/** Staff accounts in Firebase Auth. Passwords are chosen by each person through Firebase's reset email; the desk never stores one. */
import { randomBytes } from "node:crypto";
import type { Auth } from "firebase-admin/auth";
import { LiRAError } from "../../packages/contracts/errors.js";

export interface Accounts {
  signIn(email: string, password: string): Promise<string>;
  sendReset(email: string): Promise<void>;
  /** An account for this address that nobody else knows the password of; returns its id. */
  claim(email: string): Promise<string>;
  email(uid: string): Promise<string>;
  uidFor(email: string): Promise<string | undefined>;
}

/** `emulatorHost` is set only for the local emulator, which accepts any API key. */
export function firebaseAccounts(auth: Auth, apiKey: string, emulatorHost?: string): Accounts {
  const toolkit = async (action: string, body: object) => {
    const base = emulatorHost ? "http://" + emulatorHost + "/identitytoolkit.googleapis.com" : "https://identitytoolkit.googleapis.com";
    const response = await fetch(base + "/v1/accounts:" + action + "?key=" + encodeURIComponent(emulatorHost ? "local-emulator" : apiKey), {
      method: "POST", headers: { "content-type": "application/json" }, redirect: "error", signal: AbortSignal.timeout(10_000), body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({})) as { idToken?: string; error?: { message?: string } };
    return { ok: response.ok, ...result };
  };
  const uidFor = async (email: string) => auth.getUserByEmail(email).then(user => user.uid, () => undefined);
  return {
    uidFor,
    async signIn(email, password) {
      const result = await toolkit("signInWithPassword", { email, password, returnSecureToken: true });
      if (result.ok && result.idToken) return result.idToken;
      if (result.error?.message?.startsWith("TOO_MANY_ATTEMPTS")) throw new LiRAError(429, "TOO_MANY_ATTEMPTS");
      throw new LiRAError(401, "SIGN_IN_FAILED");
    },
    async sendReset(email) {
      const result = await toolkit("sendOobCode", { requestType: "PASSWORD_RESET", email });
      // An unknown address is not an error to report; a mail that could not be sent is.
      if (!result.ok && result.error?.message !== "EMAIL_NOT_FOUND") throw new LiRAError(503, "AUTHORITY_UNAVAILABLE");
    },
    async claim(email) {
      const fresh = { password: randomBytes(24).toString("base64url"), emailVerified: true, disabled: false };
      const existing = await uidFor(email);
      if (!existing) return (await auth.createUser({ email, ...fresh })).uid;
      // Someone may have registered the address first: take the password and sessions away before giving it a role.
      await auth.updateUser(existing, fresh);
      await auth.revokeRefreshTokens(existing);
      return existing;
    },
    async email(uid) { return auth.getUser(uid).then(user => user.email ?? "", () => ""); },
  };
}
