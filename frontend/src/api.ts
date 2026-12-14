/** Talks to the desk server, which forwards /v1 to the LiRA API. The token lives in this tab only. */
export type Role = "OPERATOR" | "REVIEWER" | "CENTRAL_REVIEWER" | "SAFETY_LEAD" | "ADMIN" | "DLSA_PARTNER";
export interface Session { token: string; org: string; role: Role; uid: string; calling?: "live" | "simulated"; practice?: boolean }
export class ApiError extends Error { constructor(readonly code: string, readonly status: number) { super(code); } }

const stored = sessionStorage.getItem("session");
export let session: Session | null = stored ? JSON.parse(stored) as Session : null;
export function setSession(next: Session | null) {
  session = next;
  if (next) sessionStorage.setItem("session", JSON.stringify(next));
  else sessionStorage.removeItem("session");
}
export const org = () => "/v1/orgs/" + (session?.org ?? "lira-demo");

/** Public forms cost the sender a second of computing, which a person never notices and a flood of bots does. */
async function proof(path: string): Promise<Record<string, string>> {
  if (!["/v1/public/watchlist", "/v1/public/my-land/code", "/v1/public/feedback", "/desk/reset"].includes(path)) return {};
  const { challenge, zeros } = await (await fetch("/desk/challenge")).json() as { challenge: string; zeros: string };
  for (let n = 0; ; n++) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(challenge + ":" + n)));
    if (Array.from(hash.slice(0, 4), byte => byte.toString(16).padStart(2, "0")).join("").startsWith(zeros)) return { "x-lira-proof": challenge + ":" + n };
  }
}

export async function request<T>(path: string, options: { body?: unknown; version?: number; key?: string; method?: "PATCH" } = {}): Promise<T> {
  const post = options.body !== undefined;
  let response: Response;
  try {
    const solved = post ? await proof(path) : {};
    response = await fetch(path, { method: options.method ?? (post ? "POST" : "GET"), headers: {
      ...solved,
      ...(session ? { authorization: "Bearer " + session.token } : {}),
      ...(post ? { "content-type": "application/json", "idempotency-key": options.key ?? crypto.randomUUID() } : {}),
      ...(options.version ? { "if-match": '"v' + options.version + '"' } : {}),
    }, ...(post ? { body: JSON.stringify(options.body) } : {}) });
  } catch { throw new ApiError("OFFLINE", 0); }
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { code?: string } };
    if (response.status === 401) dispatchEvent(new Event("lira:expired"));
    throw new ApiError(error.error?.code ?? "INTERNAL_ERROR", response.status);
  }
  return ((response.headers.get("content-type") ?? "").includes("json") ? response.json() : response.blob()) as Promise<T>;
}

export async function signIn(email: string, password: string) {
  setSession(null);
  const login = await request<{ token: string; org: string }>("/desk/login", { body: { email, password } });
  setSession({ ...login, role: "OPERATOR", uid: "" });
  const me = await request<{ role: Role; uid: string }>(org() + "/me");
  setSession({ ...login, role: me.role, uid: me.uid });
}

/** Opaque case ids seen in this browser, with the version last read (no personal data). */
export const recentCases = (): Record<string, number> => JSON.parse(localStorage.getItem("recent") ?? "{}") as Record<string, number>;
export function rememberCase(id: string, version: number) {
  const entries = Object.entries({ ...recentCases(), [id]: version }).slice(-12);
  localStorage.setItem("recent", JSON.stringify(Object.fromEntries(entries)));
}

// Shapes the screens read. The API validates its own replies against packages/contracts.
export interface CaseSummary { id: string; goal: string; locale: string; locality: string; stage: string; version: number; updatedAt: string }
export interface Page<T> { items: T[]; cursor: string | null }
export interface Person {
  id: string; displayToken: string; relation: { kin: string; via?: string; label: string; claim: string }; sexReported: string; alive: string; minor: boolean;
  isApplicant: boolean; protected: boolean; language?: string; channelPlan?: string; contactStatus?: string; identityTier?: string; heardAt?: string; dnc: boolean; flags: string[];
}
export interface Readiness { state: "COMPLETE" | "INCOMPLETE"; reasons: string[]; version: number }
export interface Rules { contactList: { personId: string; token: string }[]; openQuestions: string[]; routing: string[]; flags: { id: string; kind: string; persons: string[]; closed: boolean }[] }
export interface Attempt { id: string; channel: string; outcome: string; scheduledAt: string; deliveryUncertain?: boolean; providerReference?: string; deliveryConflict?: { recorded: string; provider: string } }
export interface Outreach { personId: string; token: string; protected: boolean; contactStatus?: string; heard?: boolean; attempts?: Attempt[]; next?: { code: string; at?: string } }
export interface Approval { kind: string; target: string; proposedBy: string; proposedAt: string; state: string; mine: boolean }
export interface Statement { id: string; version: number; channel: string; status: string; againstInterest: boolean; noLegalEffectNote: boolean; answers: { itemCode: string; mode: string; value: string }[]; identityTierAtTime: string; leafHash: string; createdAt: string; awaitingSecondPerson?: boolean }
export interface Mutation { id: string; status: string; version?: number; count?: number }
