import { randomUUID } from "node:crypto";

type ClientOptions = { method?: string; body?: unknown; version?: number; key?: string; binary?: boolean; signal?: AbortSignal };
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

export class Client {
  constructor(readonly origin: string, private readonly token?: string) {
    const url = new URL(origin);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
      throw new Error("Expected a loopback HTTP or explicitly authorized HTTPS API origin");
    }
  }
  async request<T>(path: string, input: ClientOptions = {}): Promise<T> {
    if (!path.startsWith("/v1/") || path.startsWith("//")) throw new Error("Unexpected API path");
    const method = input.method ?? "GET";
    const form = input.body instanceof FormData;
    const headers: Record<string, string> = this.token ? { authorization: "Bearer " + this.token } : {};
    if (method !== "GET") {
      headers["idempotency-key"] = input.key ?? randomUUID();
      if (!form) headers["content-type"] = "application/json";
    }
    if (input.version !== undefined) headers["if-match"] = '"v' + input.version + '"';
    const response = await fetch(new URL(path, this.origin), { method, headers, redirect: "error",
      ...(method !== "GET" ? { body: form ? input.body as FormData : JSON.stringify(input.body ?? {}) } : {}),
      signal: input.signal ?? AbortSignal.timeout(input.binary ? 45_000 : 12_000) });
    if (!response.ok) {
      const error = await response.json().catch(() => ({})) as { error?: { code?: string } };
      throw new ApiError(response.status, error.error?.code ?? "API_UNAVAILABLE");
    }
    return input.binary ? Buffer.from(await response.arrayBuffer()) as T : await response.json() as T;
  }
}

export async function signIn(host: string, email: string, password: string) {
  if (!/^127\.0\.0\.1:[1-9]\d{0,4}$/.test(host) || process.env.FIREBASE_PROJECT_ID !== "demo-lira") throw new Error("Demo password exchange requires local demo-lira");
  const result = await fetch("http://" + host + "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic-only", {
    method: "POST", headers: { "content-type": "application/json" }, redirect: "error",
    body: JSON.stringify({ email, password, returnSecureToken: true }), signal: AbortSignal.timeout(10_000),
  });
  if (!result.ok) throw new ApiError(result.status, "DEMO_LOGIN_FAILED");
  return (await result.json() as { idToken: string }).idToken;
}

