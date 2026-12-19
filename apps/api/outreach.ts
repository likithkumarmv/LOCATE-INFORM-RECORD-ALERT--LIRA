import { realData } from "./config.js";
import { statusAfterOptOut } from "../../packages/domain/invariants.js";
import { block, hidden, LiRAError } from "../../packages/contracts/errors.js";
import type { AlertDelivery, AnswerValue, CaseRecord, ContactAttempt, ContactPoint, Person, Role, Statement } from "../../packages/contracts/model.js";
import { normalizeNumber, dncDays } from "../../packages/domain/numberProvenance.js";
import { attemptCostPaise, callbackAt, checkKey, contactGuard, nextAction, nextStep, type LadderAction } from "../../packages/domain/outreach.js";
import type { ContactKeys, TaskQueue, TelephonyPort } from "../../packages/domain/ports.js";
import { maskDuress, seesProtected } from "../../packages/domain/protected.js";
import type { Transaction } from "../../packages/firebase/store.js";
import { casePath, Core, orgPath, type Scope, type WriteInput } from "./core.js";
import type { Statements } from "./statements.js";
import { StoreTaskQueue } from "./adapters/tasks.js";
import { TwilioTelephony } from "./adapters/telephony/twilio.js";
import { CloudTasksQueue } from "./adapters/gcp.js";
import { digest } from "./integrity.js";

type Task = Parameters<TaskQueue["enqueue"]>[0];
type TokenRow = { id: string; org: string; caseId: string; personId: string; attemptId: string };
type Loaded = { tx: Transaction; org: string; caseId: string; person: Person; attempts: ContactAttempt[]; points: ContactPoint[]; record: CaseRecord };

const scriptVersion = "first-contact-kn-v1";
const prompts = { OPENING: "OPENING_SAFETY_DPDP", MISSING: "ITEM_ANYONE_MISSING", WRONG: "ITEM_ANYONE_WRONG", READBACK: "READBACK_CONFIRM",
  CHECK: "CHECK_PRESS_3", CONSENT: "CONSENT_RECORD_RETAIN_ALERT", TAKEBACK: "STATUS_BACK", OBJECTED: "OBJECTION_NOT_FILED", DONE: "CLOSE_RECEIPT_AND_LEGAL_AID" } as const;
const itemAnswer: Record<string, AnswerValue> = { "1": "NONE", "2": "MISSING_PERSON", "3": "DISPUTE" };
const wrongAnswer: Record<string, AnswerValue> = { "1": "NONE", "2": "WRONG", "3": "DISPUTE" };
const statusOutcome: Record<string, ContactAttempt["outcome"]> = { "no-answer": "NO_ANSWER", busy: "BUSY", failed: "FAILED" };
const readers: Role[] = ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"];
const tokenPath = (token: string) => "attemptTokens/" + token;

/** M3: the outreach ladder, the call script state machine and provider webhooks. Payment state is never read here (V17). */
export class Outreach {
  constructor(readonly core: Core, private readonly keys: ContactKeys, private readonly telephony: TelephonyPort, private readonly tasks: TaskQueue,
    private readonly statements: Statements) {}

  private personPath(org: string, caseId: string, personId: string) { return casePath(org, caseId) + "/persons/" + personId; }
  private attemptPath(org: string, caseId: string, attemptId: string) { return casePath(org, caseId) + "/attempts/" + attemptId; }

  private async load(tx: Transaction, org: string, caseId: string, personId: string): Promise<Loaded> {
    const person = await tx.get<Person>(this.personPath(org, caseId, personId));
    const record = await tx.get<CaseRecord>(casePath(org, caseId));
    if (!person || !record) throw hidden();
    const attempts = (await tx.list<ContactAttempt>(casePath(org, caseId) + "/attempts", { filters: [["personId", "==", personId]], limit: 200 }))
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    const points = (await tx.list<ContactPoint>(orgPath(org) + "/contactVault", { filters: [["personId", "==", personId]], limit: 50 }))
      .filter(point => point.caseId === caseId);
    return { tx, org, caseId, person, attempts, points, record };
  }
  private usable(loaded: Loaded) { return loaded.points.find(point => point.counts && !point.blocked && point.cipher); }
  private schedule(tx: Transaction, task: Task, later: Task[]) {
    if (this.tasks instanceof StoreTaskQueue || this.tasks instanceof CloudTasksQueue) this.tasks.enqueueInTransaction(tx, task);
    else later.push(task);
  }

  async start(scope: Scope, request: WriteInput) {
    // Fake sends would use up real heirs' pre-consent cap (V9) while reaching no one.
    if (this.telephony.provider === "FAKE" && !["EMULATOR", "HOSTED_FIXTURE"].includes(this.core.config.mode)) throw block("TELEPHONY_NOT_CONFIGURED");
    const queued: Task[] = [];
    const receipt = await this.core.write(scope, request, { roles: ["OPERATOR"], match: true, open: true, case: scope.id }, async ctx => {
      queued.length = 0;
      let started = 0;
      const rules = await ctx.tx.get<{ contactList: { personId: string }[] }>(casePath(ctx.org, scope.id) + "/heirs/rules");
      if (!rules) throw block("RULES_REQUIRED");
      for (const { personId } of rules.contactList) {
        const person = await ctx.tx.get<Person>(this.personPath(ctx.org, scope.id, personId));
        if (!person || person.ladder || person.dnc) continue;
        const fastDemoFirstCall = this.core.config.mode === "HOSTED_FIXTURE" && this.core.config.fastDemoCalls && this.telephony instanceof TwilioTelephony;
        ctx.tx.put(this.personPath(ctx.org, scope.id, personId), {
          ...person, ladder: { startedAt: ctx.now, spentPaise: 0, ...(fastDemoFirstCall ? { fastDemoFirstCall: true } : {}) },
          version: person.version + 1,
        });
        this.schedule(ctx.tx, { kind: "LADDER", org: ctx.org, caseId: scope.id, personId, at: ctx.now }, queued);
        started++;
      }
      const next = { ...ctx.record!, version: ctx.record!.version + 1, stage: "OUTREACH" as const, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "OUTREACH_STARTED");
      return { id: scope.id, status: "OUTREACH_STARTED", version: next.version, count: started };
    });
    for (const task of queued) await this.tasks.enqueue(task);
    if (this.tasks instanceof CloudTasksQueue) await this.tasks.flush(this.core.store);
    return receipt;
  }

  /** Ladder state per person, without numbers; protected heirs show nothing but their token to non-central staff (V8). */
  async view(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now, member) => {
      const people = await reader.list<Person>(casePath(scope.org, scope.id) + "/persons", { order: "displayToken", limit: 41 });
      const attempts = await reader.list<ContactAttempt>(casePath(scope.org, scope.id) + "/attempts", { limit: 500 });
      const points = await reader.list<ContactPoint>(orgPath(scope.org) + "/contactVault", { filters: [["caseId", "==", scope.id]], limit: 200 });
      const next = (person: Person) => nextStep({ person, attempts: attempts.filter(row => row.personId === person.id), now, settings: this.core.config.ladder,
        hasNumber: points.some(point => point.personId === person.id && point.counts && !point.blocked && Boolean(point.cipher)), consented: Boolean(person.consentId) });
      return { checkedAt: now, items: await Promise.all(people.filter(person => person.ladder).map(row => maskDuress(row, member.role)).map(async person => person.protected && !seesProtected(member.role)
        ? { personId: person.id, token: person.displayToken, protected: true }
        : { personId: person.id, token: person.displayToken, protected: person.protected, contactStatus: person.contactStatus,
          heard: Boolean(person.heardAt), handedOff: Boolean(person.ladder?.handedOffAt), ...(next(person) ? { next: next(person)! } : {}),
          attempts: await Promise.all(attempts.filter(row => row.personId === person.id).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
            .map(async row => ({ id: row.id, channel: row.channel, outcome: row.outcome, scheduledAt: row.scheduledAt,
              ...(((row.channel === "PUSH_CALL" || row.channel === "CALLBACK" || row.channel === "SMS_HEADSUP" || row.channel === "SMS_INFO") && row.startedAt && !row.endedAt) && Date.parse(now) - Date.parse(row.startedAt) >= 120_000 ? { deliveryUncertain: true } : {}),
              ...(member.role === "CENTRAL_REVIEWER" && row.providerRefCipher ? { providerReference: await this.keys.open(row.providerRefCipher) } : {}),
              ...(member.role === "CENTRAL_REVIEWER" && row.smsReconciledAt && row.lateSmsOutcome && ["DELIVERED", "UNDELIVERED", "NOT_SENT"].includes(row.outcome)
                ? { deliveryConflict: { recorded: row.outcome, provider: row.lateSmsOutcome } } : {}) }))) })) };
    }, readers);
  }

  /** A reviewer reconciles an uncertain call against the provider; this never retries a call. */
  async reconcileCall(scope: Scope, request: WriteInput, attemptId: string, outcome: "FAILED" | "NO_ANSWER" | "BUSY" | "COMPLETED") {
    const queued: Task[] = [];
    const receipt = await this.core.write(scope, request, { roles: ["CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      queued.length = 0;
      const path = this.attemptPath(ctx.org, scope.id, attemptId);
      const attempt = await ctx.tx.get<ContactAttempt>(path);
      if (!attempt || !["PUSH_CALL", "CALLBACK"].includes(attempt.channel)) throw hidden();
      if (!attempt.startedAt || attempt.endedAt || Date.parse(ctx.now) - Date.parse(attempt.startedAt) < 120_000) throw block("CALL_NOT_UNCERTAIN");
      // A completed provider call alone does not establish that an heir answered any question.
      ctx.tx.put(path, { ...attempt, outcome: outcome === "COMPLETED" ? "ANSWERED_ABANDONED" : outcome, endedAt: ctx.now });
      this.schedule(ctx.tx, { kind: "LADDER", org: ctx.org, caseId: scope.id, personId: attempt.personId, at: ctx.now }, queued);
      this.core.audit(ctx, "CALL_RECONCILED", attemptId);
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      return { id: attemptId, status: "CALL_RECONCILED", version: next.version };
    });
    for (const task of queued) await this.tasks.enqueue(task);
    if (this.tasks instanceof CloudTasksQueue) await this.tasks.flush(this.core.store);
    return receipt;
  }

  /** A provider check resolves a possibly sent message without sending it a second time. */
  async reconcileSms(scope: Scope, request: WriteInput, attemptId: string, outcome: "DELIVERED" | "UNDELIVERED" | "NOT_SENT") {
    const queued: Task[] = [];
    const receipt = await this.core.write(scope, request, { roles: ["CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      queued.length = 0;
      const path = this.attemptPath(ctx.org, scope.id, attemptId);
      const attempt = await ctx.tx.get<ContactAttempt>(path);
      if (!attempt || !["SMS_HEADSUP", "SMS_INFO"].includes(attempt.channel)) throw hidden();
      if (!attempt.startedAt || attempt.endedAt || Date.parse(ctx.now) - Date.parse(attempt.startedAt) < 120_000) throw block("SMS_NOT_UNCERTAIN");
      const alertRows = await this.alertRows(ctx.tx, ctx.org, attempt.id);
      ctx.tx.put(path, { ...attempt, outcome, endedAt: ctx.now, smsReconciledAt: ctx.now });
      this.updateAlertState(ctx.tx, ctx.org, alertRows, outcome === "DELIVERED" ? "DELIVERED" : outcome === "UNDELIVERED" ? "UNDELIVERED" : "NOT_SENT");
      if (attempt.channel === "SMS_HEADSUP") this.schedule(ctx.tx, { kind: "LADDER", org: ctx.org, caseId: scope.id, personId: attempt.personId, at: ctx.now }, queued);
      this.core.audit(ctx, "SMS_RECONCILED", attemptId);
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      return { id: attemptId, status: "SMS_RECONCILED", version: next.version };
    });
    for (const task of queued) await this.tasks.enqueue(task);
    if (this.tasks instanceof CloudTasksQueue) await this.tasks.flush(this.core.store);
    return receipt;
  }

  /** Internal task delivery (Cloud Tasks in hosted modes, the memory queue in EMULATOR). */
  async runTask(headers: Record<string, string | string[] | undefined>, task: Task) {
    // shortcut: Cloud Tasks will authenticate with OIDC (M10); EMULATOR shares the webhook secret.
    this.verify(headers);
    const later: Task[] = [];
    const sends: (() => Promise<void>)[] = [];
    await this.core.store.transaction(async tx => {
      // Firestore re-runs this body on contention: drop what an aborted run queued, or a heir is called twice (V9).
      later.length = 0;
      sends.length = 0;
      const loaded = await this.load(tx, task.org, task.caseId, task.personId);
      const now = this.core.clock();
      if (task.kind === "CALLBACK") {
        const attempt = loaded.attempts.find(row => row.id === task.attemptId);
        const point = loaded.points.find(row => row.id === attempt?.contactPointId);
        if (!attempt || attempt.outcome !== "QUEUED" || attempt.startedAt || !point?.cipher || point.blocked || loaded.person.dnc) return;
        sends.push(await this.dial(loaded, attempt, point, now));
        return;
      }
      const action = this.next(loaded, now);
      if (!("at" in action)) {
        if (action.kind === "HANDOFF_NEUTRAL_FUND") {
          // T76: the cost cap hands the heir to the neutral fund; it never marks them not reached.
          tx.put(this.personPath(task.org, task.caseId, task.personId), { ...loaded.person,
            ladder: { ...loaded.person.ladder!, handedOffAt: now }, version: loaded.person.version + 1 });
          this.audit(tx, task.org, task.caseId, "OUTREACH_HANDED_TO_NEUTRAL_FUND", task.personId, now);
        }
        return;
      }
      if (action.at > now) { this.schedule(tx, { ...task, at: action.at }, later); return; }
      sends.push(...await this.execute(loaded, action, now));
      let next = this.next(loaded, now);
      // With no SMS dispatch to wait for, prepare the eligible first call in the same transaction.
      if (loaded.person.ladder?.fastDemoFirstCall && action.kind === "SMS_HEADSUP" &&
        next.kind === "PUSH_CALL" && next.at <= now && !loaded.attempts.some(row => row.channel === "PUSH_CALL")) {
        sends.push(...await this.execute(loaded, next, now));
        next = this.next(loaded, now);
      }
      if ("at" in next) this.schedule(tx, { ...task, at: next.at > now ? next.at : now }, later);
    });
    for (const send of sends) await send();
    // Memory queues are scheduled after the transaction. Stored queues already staged the next task.
    for (const task of later) {
      if (task.at <= this.core.clock()) {
        const next = await this.core.store.transaction(async tx => this.next(await this.load(tx, task.org, task.caseId, task.personId), this.core.clock()));
        if ("at" in next) await this.tasks.enqueue({ ...task, at: next.at > this.core.clock() ? next.at : this.core.clock() });
      } else await this.tasks.enqueue(task);
    }
    if (this.tasks instanceof CloudTasksQueue) await this.tasks.flush(this.core.store);
  }

  private next(loaded: Loaded, now: string): LadderAction {
    return nextAction({ person: loaded.person, attempts: loaded.attempts, hasNumber: Boolean(this.usable(loaded)),
      consented: Boolean(loaded.person.consentId), now, settings: this.core.config.ladder });
  }

  private attempt(loaded: Loaded, channel: ContactAttempt["channel"], now: string, extra: Partial<ContactAttempt> = {}) {
    const row: ContactAttempt = { id: this.core.ids(), personId: loaded.person.id, channel, preConsent: !loaded.person.consentId,
      scheduledAt: now, outcome: "QUEUED", costPaise: attemptCostPaise[channel], ...extra };
    loaded.tx.create(this.attemptPath(loaded.org, loaded.caseId, row.id), row);
    loaded.attempts.push(row);
    const ladder = loaded.person.ladder;
    loaded.person = { ...loaded.person, contactStatus: loaded.person.contactStatus === "NOT_STARTED" && ladder ? "IN_PROGRESS" : loaded.person.contactStatus,
      ...(ladder ? { ladder: { ...ladder, spentPaise: ladder.spentPaise + row.costPaise } } : {}) };
    return row;
  }
  private savePerson(loaded: Loaded) {
    loaded.person = { ...loaded.person, version: loaded.person.version + 1 };
    loaded.tx.put(this.personPath(loaded.org, loaded.caseId, loaded.person.id), loaded.person);
  }
  private audit(tx: Transaction, org: string, caseId: string, kind: string, target: string, now: string) {
    const id = this.core.ids();
    tx.create(orgPath(org) + "/audit/" + id, { id, kind, actor: "lira-outreach", occurredAt: now, caseId, target });
  }

  private async execute(loaded: Loaded, action: Extract<LadderAction, { at: string }>, now: string) {
    const sends: (() => Promise<void>)[] = [];
    const point = this.usable(loaded);
    const guard = (channel: ContactAttempt["channel"]) => {
      if (!contactGuard(loaded.attempts, channel, Boolean(loaded.person.consentId), this.core.config.ladder)) throw new LiRAError(500, "CONTACT_CAP_BREACH");
    };
    if (action.kind === "SMS_HEADSUP" && point) {
      guard("SMS_HEADSUP");
      const texts = this.telephony.sendsSms !== false && (this.telephony.canSendSms?.("HEADSUP_KN") ?? true);
      const row = this.attempt(loaded, "SMS_HEADSUP", now, { contactPointId: point.id, ...(texts ? { startedAt: now } : { outcome: "NOT_SENT" as const, endedAt: now }) });
      if (texts) {
        const token = this.token(loaded, row.id);
        const to = await this.keys.open(point.cipher);
        // I07: neutral wording for a phone others may share: village only, no relative names.
        sends.push(() => this.dispatchSms(loaded, row, { templateId: "HEADSUP_KN", vars: { village: loaded.record.material.input.locality }, to, attemptToken: token }));
      }
    } else if (action.kind === "PUSH_CALL" && point) {
      guard("PUSH_CALL");
      const row = this.attempt(loaded, "PUSH_CALL", now, { contactPointId: point.id, script: { step: "OPENING", answers: {} } });
      sends.push(await this.dial(loaded, row, point, now));
    } else if (action.kind === "IN_PERSON" || action.kind === "IN_PERSON_ESCALATION") {
      this.attempt(loaded, "IN_PERSON", now);
    } else if (action.kind === "LETTER") {
      this.attempt(loaded, "LETTER", now);
    } else if (action.kind === "ALTERNATE_NUMBER_REQUEST") {
      // I11: other heirs are asked for another number one way only; they never learn the outcome.
      loaded.person = { ...loaded.person, ladder: { ...loaded.person.ladder!, alternateRequestedAt: now } };
      const requestId = this.core.ids();
      loaded.tx.create(casePath(loaded.org, loaded.caseId) + "/alternateRequests/" + requestId, { id: requestId, personId: loaded.person.id, at: now, state: "OPEN" });
    }
    this.savePerson(loaded);
    return sends;
  }

  private token(loaded: Loaded, attemptId: string) {
    const token = this.core.ids() + this.core.ids();
    loaded.tx.create(tokenPath(token), { id: token, org: loaded.org, caseId: loaded.caseId, personId: loaded.person.id, attemptId } satisfies TokenRow);
    return token;
  }
  private async dial(loaded: Loaded, attempt: ContactAttempt, point: ContactPoint, now: string) {
    const token = this.token(loaded, attempt.id);
    const to = await this.keys.open(point.cipher);
    attempt.startedAt = now;
    loaded.tx.put(this.attemptPath(loaded.org, loaded.caseId, attempt.id), { ...attempt, script: attempt.script ?? { step: "OPENING", answers: {} } });
    const language = loaded.person.language;
    return async () => {
      const { providerRef } = await this.telephony.startCall({ attemptToken: token, to, scriptVersion, ...(language ? { language } : {}) });
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(providerRef) || ["unknown", "failed", "not-allowed"].includes(providerRef)) return;
      const providerRefCipher = await this.keys.seal(providerRef);
      const path = this.attemptPath(loaded.org, loaded.caseId, attempt.id);
      await this.core.store.transaction(async tx => {
        const current = await tx.get<ContactAttempt>(path);
        if (current) tx.put(path, { ...current, providerRefCipher, providerRefHash: digest([providerRef]) });
      });
    };
  }

  private async dispatchSms(loaded: Loaded, attempt: ContactAttempt, input: Parameters<TelephonyPort["sendSms"]>[0]) {
    const { providerRef } = await this.telephony.sendSms(input);
    const accepted = /^[A-Za-z0-9_-]{1,100}$/.test(providerRef) && !["unknown", "failed", "not-allowed"].includes(providerRef);
    const providerRefCipher = accepted ? await this.keys.seal(providerRef) : undefined;
    const later: Task[] = [];
    await this.core.store.transaction(async tx => {
      later.length = 0;
      const current = await this.load(tx, loaded.org, loaded.caseId, loaded.person.id);
      const row = current.attempts.find(item => item.id === attempt.id);
      if (!row) return;
      const alertRows = await this.alertRows(tx, loaded.org, row.id);
      if (accepted && !row.endedAt && !row.providerRefHash) {
        row.providerRefHash = digest([providerRef]);
        row.providerRefCipher = providerRefCipher;
        tx.put(this.attemptPath(loaded.org, loaded.caseId, row.id), row);
      } else if (!accepted && providerRef !== "unknown" && !row.endedAt) {
        tx.put(this.attemptPath(loaded.org, loaded.caseId, row.id), { ...row, outcome: providerRef === "not-allowed" ? "NOT_SENT" : "FAILED", endedAt: this.core.clock() });
      }
      this.updateAlertState(tx, loaded.org, alertRows, accepted ? "PROVIDER_ACCEPTED" : providerRef === "unknown" ? "DELIVERY_UNKNOWN" : providerRef === "not-allowed" ? "NOT_SENT" : "FAILED", true);
      if (accepted && !row.endedAt && row.channel === "SMS_HEADSUP") {
        const next = this.next(current, this.core.clock());
        if ("at" in next) this.schedule(tx, { kind: "LADDER", org: loaded.org, caseId: loaded.caseId, personId: loaded.person.id, at: next.at }, later);
      }
    });
    for (const task of later) await this.tasks.enqueue(task);
    if (this.tasks instanceof CloudTasksQueue) await this.tasks.flush(this.core.store);
  }

  private alertRows(tx: Transaction, org: string, attemptId: string) {
    return tx.list<AlertDelivery>(orgPath(org) + "/alertOutbox", { filters: [["attemptId", "==", attemptId]], limit: 2 });
  }
  private updateAlertState(tx: Transaction, org: string, rows: AlertDelivery[], state: "PROVIDER_ACCEPTED" | "DELIVERED" | "UNDELIVERED" | "DELIVERY_UNKNOWN" | "NOT_SENT" | "FAILED", onlyQueued = false) {
    for (const row of rows) {
      if (onlyQueued && row.state !== "QUEUED") continue;
      if (!onlyQueued && ["DELIVERED", "UNDELIVERED", "NOT_SENT", "FAILED"].includes(row.state)) continue;
      tx.put(orgPath(org) + "/alertOutbox/" + row.id, { ...row, state });
    }
  }

  private verify(headers: Record<string, string | string[] | undefined>) {
    if (!this.telephony.verifyWebhook(headers)) throw new LiRAError(401, "WEBHOOK_UNVERIFIED");
  }
  private async byToken(tx: Transaction, token: string) {
    const row = await tx.get<TokenRow>(tokenPath(token));
    if (!row) throw hidden();
    const loaded = await this.load(tx, row.org, row.caseId, row.personId);
    const attempt = loaded.attempts.find(item => item.id === row.attemptId);
    if (!attempt) throw hidden();
    return { row, loaded, attempt };
  }

  /** DTMF script (spec 5.2): safety opening, two facts-only items with readback, then consent. Press 9 records nothing (S04). */
  async gather(headers: Record<string, string | string[] | undefined>, body: { attemptToken: string; digits?: string; spoken?: boolean }) {
    this.verify(headers);
    return this.step(body);
  }

  /** The keypad in the desk: the same state machine as a phone call. Practice mode only: anywhere else, staff pressing keys would forge a heir's answer. */
  async simulate(scope: Scope, request: WriteInput, personId: string) {
    if (this.core.config.mode !== "EMULATOR") throw block("SIMULATOR_NOT_ALLOWED");
    let token = "";
    const receipt = await this.core.write(scope, request, { roles: ["OPERATOR"], match: true, open: true, case: scope.id }, async ctx => {
      const loaded = await this.load(ctx.tx, ctx.org, scope.id, personId);
      if (loaded.person.dnc) throw block("HEIR_DECLINED_CONTACT");
      const row = this.attempt(loaded, "CALLBACK", ctx.now, { simulated: true, script: { step: "OPENING", answers: {} } });
      token = this.token(loaded, row.id);
      this.savePerson(loaded);
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "SIMULATED_CALL_STARTED", personId);
      return { id: row.id, status: "SIMULATED_CALL", version: next.version };
    });
    return { ...receipt, attemptToken: token, prompt: prompts.OPENING };
  }

  async simulateStep(scope: Scope, body: { attemptToken: string; digits: string }) {
    if (this.core.config.mode !== "EMULATOR") throw block("SIMULATOR_NOT_ALLOWED");
    await this.core.read(scope, async (_row, reader) => {
      const row = await reader.get<TokenRow>(tokenPath(body.attemptToken));
      const attempt = row && row.caseId === scope.id ? await reader.get<ContactAttempt>(this.attemptPath(scope.org, scope.id, row.attemptId)) : undefined;
      if (!attempt?.simulated) throw hidden();
    }, ["OPERATOR"]);
    return this.step(body);
  }

  /** Withdrawal is as easy as consent: the number is deleted and blocked everywhere for 90 days. */
  private async withdraw(tx: Transaction, org: string, lookup: string, points: ContactPoint[], now: string) {
    tx.put(orgPath(org) + "/dnc/" + lookup, { id: lookup, until: new Date(Date.parse(now) + dncDays * 86_400_000).toISOString(), at: now });
    for (const point of points) {
      tx.put(orgPath(org) + "/contactVault/" + point.id, { ...point, cipher: "", hint: "", counts: false, blocked: true, blockReason: "DNC" });
      const person = await tx.get<Person>(this.personPath(org, point.caseId, point.personId));
      if (person && !person.dnc) tx.put(this.personPath(org, point.caseId, point.personId),
        { ...person, dnc: true, contactStatus: statusAfterOptOut(person), version: person.version + 1 });
      this.audit(tx, org, point.caseId, "CONTACT_DECLINED_BY_HEIR", point.personId, now);
    }
  }

  private async step(body: { attemptToken: string; digits?: string; spoken?: boolean }) {
    let receipt: (() => Promise<void>) | undefined;
    const reply = await this.core.store.transaction(async tx => {
      receipt = undefined;
      const { loaded, attempt } = await this.byToken(tx, body.attemptToken);
      const now = this.core.clock();
      const script = attempt.script ?? { step: "OPENING" as const, answers: {} };
      const save = (next: ContactAttempt) => tx.put(this.attemptPath(loaded.org, loaded.caseId, attempt.id), next);
      const reply = (step: keyof typeof prompts) => ({ prompt: step === "CHECK" ? "CHECK_PRESS_" + checkKey(attempt.id) : prompts[step], done: step === "DONE" || step === "OBJECTED" });
      if (script.step === "DONE" || (body.digits === undefined && !body.spoken)) return reply(script.step);
      if (body.digits === "*") {
        // Someone is pressing the caller. Record nothing they were made to say, protect them, and sound exactly like a normal ending.
        save({ ...attempt, outcome: "ANSWERED_ABANDONED", endedAt: now, script: { step: "DONE", answers: {} } });
        const id = this.core.ids();
        tx.create(casePath(loaded.org, loaded.caseId) + "/safetyAlerts/" + id, { id, personId: loaded.person.id, at: now });
        loaded.person = { ...loaded.person, protected: true, channelPlan: "IN_PERSON_DAY0", duressAt: now };
        this.savePerson(loaded);
        return reply("DONE");
      }
      if (body.digits === "8") {
        save({ ...attempt, outcome: "ANSWERED_ABANDONED", endedAt: now, script: { step: "DONE", answers: {} } });
        const own = loaded.points.filter(point => point.lookupHmac);
        if (own.length) for (const point of own) await this.withdraw(tx, loaded.org, point.lookupHmac, [point], now);
        else tx.put(this.personPath(loaded.org, loaded.caseId, loaded.person.id), { ...loaded.person, dnc: true, contactStatus: statusAfterOptOut(loaded.person), version: loaded.person.version + 1 });
        return { prompt: "LATER_GOODBYE", done: true };
      }
      if (body.spoken && (script.step === "MISSING" || script.step === "WRONG")) {
        // A spoken answer is held for human review (R02); "NONE" is only a placeholder until then.
        const step = script.step === "MISSING" ? "WRONG" as const : "READBACK" as const;
        // A voice agent may send what it understood with the spoken flag; a reviewer still confirms it.
        const understood = (script.step === "MISSING" ? itemAnswer : wrongAnswer)[body.digits ?? "1"] ?? "NONE";
        save({ ...attempt, script: { ...script, step, answers: { ...script.answers, [script.step]: understood }, spoken: [...(script.spoken ?? []), script.step] } });
        return reply(step);
      }
      const digits = body.digits ?? "";
      const ask = (key: number) => ({ prompt: "CHECK_PRESS_" + key, done: false });
      const heard = async () => {
        const answers = (["MISSING", "WRONG"] as const).filter(item => script.answers[item]).map(item => ({
          itemCode: item === "MISSING" ? "ANYONE_MISSING" : "ANYONE_WRONG", value: script.answers[item]!,
          mode: script.spoken?.includes(item) ? "SPOKEN" as const : "DTMF" as const }));
        const { statement, outcome } = await this.statements.record(tx, { org: loaded.org, caseId: loaded.caseId, person: loaded.person,
          channel: attempt.channel === "CALLBACK" ? "CALLBACK" : "CALL", contactRef: attempt.id, answers, identityTier: loaded.person.identityTier, now });
        save({ ...attempt, outcome: "READBACK_COMPLETE", script: { ...script, step: "CONSENT", statementId: statement.id } });
        loaded.person = { ...loaded.person, heardAt: loaded.person.heardAt ?? now, contactStatus: outcome.contactStatus };
        this.savePerson(loaded);
        this.audit(tx, loaded.org, loaded.caseId, "HEIR_READBACK_COMPLETE", loaded.person.id, now);
        return reply("CONSENT");
      };
      if (script.step === "OPENING") {
        if (digits === "9" || digits === "0") {
          // Later, or a person later: the answers are never recorded; "0" queues a central operator call.
          if (digits === "0") this.attempt(loaded, "OPERATOR_CALL", now);
          save({ ...attempt, outcome: digits === "9" ? "PRESSED_9_LATER" : "ANSWERED_ABANDONED", endedAt: now, script: { step: "DONE", answers: {} } });
          if (digits === "0") this.savePerson(loaded);
          return { prompt: "LATER_GOODBYE", done: true };
        }
        if (digits !== "1") return reply("OPENING");
        // The notice was heard and accepted before any question about the family.
        const dpdp = { noticeVersion: "dpdp-ivr-v2", language: loaded.person.language ?? "kn", at: now, purposeCodes: ["FAMILY_COMPLETENESS", "STATEMENT_RECORD"] };
        const consented = { ...loaded.person, dpdpConsentAt: loaded.person.dpdpConsentAt ?? now };
        if (attempt.channel === "CALLBACK" && loaded.person.heardAt) {
          // Never on a shared number: whoever picks up would hear her answers and could change them. A person goes instead.
          const own = loaded.points.find(row => row.id === attempt.contactPointId);
          const sharers = own?.lookupHmac ? await tx.list<ContactPoint>(orgPath(loaded.org) + "/contactVault", { filters: [["lookupHmac", "==", own.lookupHmac]], limit: 50 }) : [];
          if (sharers.some(row => row.caseId === loaded.caseId && row.personId !== loaded.person.id)) {
            this.attempt(loaded, "OPERATOR_CALL", now);
            save({ ...attempt, dpdp, outcome: "ANSWERED_ABANDONED", endedAt: now, script: { step: "DONE", answers: {} } });
            this.savePerson(loaded);
            return { prompt: "LATER_GOODBYE", done: true };
          }
          // A heir who calls back hears their own last answers again, on their own number.
          const last = (await tx.list<Statement>(casePath(loaded.org, loaded.caseId) + "/statements", { filters: [["personId", "==", loaded.person.id]], limit: 100 }))
            .sort((a, b) => a.version - b.version).at(-1);
          const key = (code: string) => String({ NONE: 1, MISSING_PERSON: 2, WRONG: 2, DISPUTE: 3 }[last?.answers.find(item => item.itemCode === code)?.value as "NONE"] ?? 1);
          save({ ...attempt, dpdp, outcome: "READBACK_COMPLETE", script: { step: "TAKEBACK", answers: {} } });
          return { prompt: "STATUS_BACK", done: false, answers: { missing: key("ANYONE_MISSING"), wrong: key("ANYONE_WRONG") } };
        }
        const people = (await tx.list<Person>(casePath(loaded.org, loaded.caseId) + "/persons", { limit: 41 })).filter(row => row.alive.state !== "DEATH_VERIFIED");
        const child = (sex: Person["sexReported"]) => people.filter(row => row.relationToDeceased.kin === "CHILD" && !row.relationToDeceased.via && row.sexReported === sex).length;
        const family = { sons: child("M"), daughters: child("F"), spouses: people.filter(row => row.relationToDeceased.kin === "SPOUSE" && !row.relationToDeceased.via).length, others: 0 };
        family.others = people.length - family.sons - family.daughters - family.spouses;
        save({ ...attempt, dpdp, script: { ...script, step: "MISSING" } });
        loaded.person = consented;
        this.savePerson(loaded);
        return { ...reply("MISSING"), family };
      }
      if (script.step === "MISSING" || script.step === "WRONG") {
        const value = (script.step === "MISSING" ? itemAnswer : wrongAnswer)[digits];
        if (!value) return reply(script.step);
        const step = script.step === "MISSING" ? "WRONG" as const : "READBACK" as const;
        save({ ...attempt, script: { ...script, step, answers: { ...script.answers, [script.step]: value } } });
        return reply(step);
      }
      if (script.step === "READBACK") {
        if (digits === "2") { save({ ...attempt, script: { step: "MISSING", answers: {} } }); return reply("MISSING"); }
        if (digits !== "1") return reply("READBACK");
        // A clean yes must be proven. Anything else is recorded at once: no one has to pass a test to object.
        const spoken = Boolean(script.spoken?.length);
        if (!spoken && script.answers.MISSING === "NONE" && script.answers.WRONG === "NONE") {
          save({ ...attempt, script: { ...script, step: "CHECK", misses: 0 } });
          return ask(checkKey(attempt.id));
        }
        return heard();
      }
      if (script.step === "TAKEBACK") {
        // A yes can always be taken back, by the person who gave it, with one key and no reason.
        save({ ...attempt, endedAt: now, script: { step: "DONE", answers: {} } });
        if (digits !== "3") return reply("DONE");
        const { outcome } = await this.statements.record(tx, { org: loaded.org, caseId: loaded.caseId, person: loaded.person, channel: "CALLBACK", contactRef: attempt.id,
          answers: [{ itemCode: "ANYONE_WRONG", value: "DISPUTE", mode: "DTMF" }], identityTier: loaded.person.identityTier, now });
        loaded.person = { ...loaded.person, contactStatus: outcome.contactStatus };
        this.savePerson(loaded);
        this.audit(tx, loaded.org, loaded.caseId, "HEIR_TOOK_BACK_YES", loaded.person.id, now);
        return reply("OBJECTED");
      }
      if (script.step === "CHECK") {
        const key = checkKey(attempt.id);
        if (digits === String(key)) return heard();
        if (!script.misses) { save({ ...attempt, script: { ...script, misses: 1 } }); return ask(key); }
        // Nothing is recorded as agreed. The ladder carries on and a person goes to explain face to face.
        save({ ...attempt, outcome: "NOT_UNDERSTOOD", endedAt: now, script: { step: "DONE", answers: {} } });
        if (!loaded.person.heardAt && ["NOT_STARTED", "IN_PROGRESS", "HEARD_NOT_CONFIRMED"].includes(loaded.person.contactStatus)) {
          loaded.person = { ...loaded.person, contactStatus: "HEARD_NOT_CONFIRMED", channelPlan: "IN_PERSON_DAY0" };
          this.savePerson(loaded);
        }
        this.audit(tx, loaded.org, loaded.caseId, "HEIR_YES_NOT_PROVEN", loaded.person.id, now);
        return { prompt: "NOT_CONFIRMED_GOODBYE", done: true };
      }
      if (digits !== "1" && digits !== "2") return reply("CONSENT");
      save({ ...attempt, endedAt: now, script: { ...script, step: "DONE", consent: digits === "1" } });
      if (digits === "1") {
        const consent = await this.statements.consent(tx, { org: loaded.org, caseId: loaded.caseId, person: loaded.person, via: "CALL", now });
        loaded.person = { ...loaded.person, consentId: consent.id };
        this.savePerson(loaded);
        const statement = await tx.get<Statement>(casePath(loaded.org, loaded.caseId) + "/statements/" + script.statementId);
        const point = loaded.points.find(row => row.id === attempt.contactPointId);
        if (statement && point?.cipher && !point.blocked) {
          const token = this.token(loaded, attempt.id);
          receipt = () => this.statements.sendReceipt(point, statement, token);
        }
      }
      return reply(Object.values(script.answers).some(value => value !== "NONE") ? "OBJECTED" : "DONE");
    });
    if (receipt) await receipt();
    return reply;
  }

  async status(headers: Record<string, string | string[] | undefined>, body: { attemptToken: string; status: string }) {
    this.verify(headers);
    const queued: Task[] = [];
    await this.core.store.transaction(async tx => {
      queued.length = 0;
      const { row, loaded, attempt } = await this.byToken(tx, body.attemptToken);
      if (attempt.channel !== "PUSH_CALL" && attempt.channel !== "CALLBACK") return undefined;
      const now = this.core.clock();
      // A replayed or late status never rewrites a call that already ended; the ladder is still re-planned.
      if (!attempt.endedAt) {
        const outcome = statusOutcome[body.status] ?? (["READBACK_COMPLETE", "PRESSED_9_LATER", "ANSWERED_ABANDONED", "NOT_UNDERSTOOD"].includes(attempt.outcome) ? attempt.outcome : "ANSWERED_ABANDONED");
        tx.put(this.attemptPath(loaded.org, loaded.caseId, attempt.id), { ...attempt, outcome, endedAt: now });
      }
      this.schedule(tx, { kind: "LADDER", org: row.org, caseId: row.caseId, personId: row.personId, at: now }, queued);
    });
    for (const task of queued) await this.tasks.enqueue(task);
    if (this.tasks instanceof CloudTasksQueue) await this.tasks.flush(this.core.store);
    return { ok: true };
  }

  async smsStatus(headers: Record<string, string | string[] | undefined>, body: { attemptToken: string; status: "delivered" | "undelivered" }) {
    this.verify(headers);
    const queued: Task[] = [];
    await this.core.store.transaction(async tx => {
      queued.length = 0;
      const { loaded, attempt } = await this.byToken(tx, body.attemptToken);
      if (!["SMS_HEADSUP", "SMS_INFO"].includes(attempt.channel)) return;
      const now = this.core.clock();
      const providerOutcome = body.status === "delivered" ? "DELIVERED" : "UNDELIVERED";
      const alertRows = await this.alertRows(tx, loaded.org, attempt.id);
      if (attempt.endedAt) {
        if (attempt.smsReconciledAt && attempt.outcome !== providerOutcome && attempt.lateSmsOutcome !== providerOutcome) {
          tx.put(this.attemptPath(loaded.org, loaded.caseId, attempt.id), { ...attempt, lateSmsOutcome: providerOutcome, lateSmsOutcomeAt: now });
          this.audit(tx, loaded.org, loaded.caseId, "SMS_PROVIDER_CONFLICT", attempt.id, now);
        }
        return;
      }
      tx.put(this.attemptPath(loaded.org, loaded.caseId, attempt.id), { ...attempt, outcome: providerOutcome, endedAt: now });
      this.updateAlertState(tx, loaded.org, alertRows, providerOutcome);
      if (attempt.channel === "SMS_HEADSUP" && attempt.startedAt && !attempt.providerRefHash) {
        this.schedule(tx, { kind: "LADDER", org: loaded.org, caseId: loaded.caseId, personId: loaded.person.id, at: now }, queued);
      }
    });
    for (const task of queued) await this.tasks.enqueue(task);
    if (this.tasks instanceof CloudTasksQueue) await this.tasks.flush(this.core.store);
    return { ok: true };
  }

  /** A heir's missed call asks for a callback (I03); STOP opts out everywhere (I12). Unknown numbers learn nothing. */
  async inbound(headers: Record<string, string | string[] | undefined>, body: { from: string; org: string; kind: "MISSED_CALL" | "OPT_OUT" }) {
    this.verify(headers);
    const normalized = normalizeNumber("MOBILE", body.from);
    if (!normalized) return { ok: true };
    const lookup = await this.keys.lookup(normalized);
    const queued: Task[] = [];
    await this.core.store.transaction(async tx => {
      queued.length = 0;
      const now = this.core.clock();
      const points = await tx.list<ContactPoint>(orgPath(body.org) + "/contactVault", { filters: [["lookupHmac", "==", lookup]], limit: 50 });
      if (body.kind === "OPT_OUT") {
        await this.withdraw(tx, body.org, lookup, points, now);
        return;
      }
      for (const point of points.filter(row => !row.blocked && row.cipher)) {
        const loaded = await this.load(tx, body.org, point.caseId, point.personId);
        if (loaded.person.dnc) continue;
        const at = callbackAt(now, this.core.config.ladder);
        const row = this.attempt(loaded, "CALLBACK", at, { contactPointId: point.id, script: { step: "OPENING", answers: {} } });
        this.savePerson(loaded);
        this.schedule(tx, { kind: "CALLBACK", org: body.org, caseId: point.caseId, personId: point.personId, attemptId: row.id, at }, queued);
      }
    });
    for (const task of queued) await this.tasks.enqueue(task);
    if (this.tasks instanceof CloudTasksQueue) await this.tasks.flush(this.core.store);
    return { ok: true };
  }

  /**
   * A05: one message to every heir at the same moment. Protected heirs are told by central staff (never by SMS),
   * and a heir whose pre-consent SMS is used up gets a letter instead (V9). Returns the sends to run after commit.
   */
  async notifyAll(tx: Transaction, org: string, caseId: string, templateId: string, vars: Record<string, string>, now: string, only?: Set<string>) {
    const sends: (() => Promise<void>)[] = [];
    const channels: Record<string, "SMS_INFO" | "LETTER" | "OPERATOR_CALL"> = {};
    const attemptIds: Record<string, string> = {};
    // Stand-in telephony tells no one, so with real data every notice goes by letter instead of a pretend SMS.
    const reaches = this.telephony.sendsSms !== false && (this.telephony.canSendSms?.(templateId) ?? true) && (this.telephony.provider !== "FAKE" || !realData(this.core.config.mode));
    for (const person of await tx.list<Person>(casePath(org, caseId) + "/persons", { limit: 41 })) {
      if ((person.dnc && person.heardAt) || person.alive.state === "DEATH_VERIFIED" || (only && !only.has(person.id))) continue;
      const loaded = await this.load(tx, org, caseId, person.id);
      const point = this.usable(loaded);
      if (person.protected) channels[person.id] = this.attempt(loaded, "OPERATOR_CALL", now).channel as "OPERATOR_CALL";
      else if (!person.dnc && reaches && point && contactGuard(loaded.attempts, "SMS_INFO", Boolean(person.consentId), this.core.config.ladder)) {
        const row = this.attempt(loaded, "SMS_INFO", now, { contactPointId: point.id, startedAt: now });
        const token = this.token(loaded, row.id);
        const to = await this.keys.open(point.cipher);
        sends.push(() => this.dispatchSms(loaded, row, { templateId, vars, to, attemptToken: token }));
        channels[person.id] = "SMS_INFO";
        attemptIds[person.id] = row.id;
      } else channels[person.id] = this.attempt(loaded, "LETTER", now).channel as "LETTER";
      this.savePerson(loaded);
    }
    return { sends, channels, attemptIds };
  }

  /** In-person visit record: geo-hash and photo hash only, never the photo (spec 6.1). */
  async visit(scope: Scope, request: WriteInput, attemptId: string, input: { found: boolean; geoHash: string; photoSha256: string; heirCodeOk: boolean }) {
    return this.core.write(scope, request, { roles: ["OPERATOR"], match: true, open: true, case: scope.id }, async ctx => {
      const path = this.attemptPath(ctx.org, scope.id, attemptId);
      const attempt = await ctx.tx.get<ContactAttempt>(path);
      if (!attempt || attempt.channel !== "IN_PERSON") throw hidden();
      if (attempt.outcome !== "QUEUED") throw block("VISIT_ALREADY_RECORDED");
      ctx.tx.put(path, { ...attempt, outcome: input.found ? "VISIT_DONE" : "VISIT_NOT_FOUND", endedAt: ctx.now,
        visit: { operatorUid: ctx.member.uid, geoHash: input.geoHash, photoSha256: input.photoSha256, heirCodeOk: input.heirCodeOk } });
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "VISIT_RECORDED", attempt.personId);
      return { id: attemptId, status: input.found ? "VISIT_DONE" : "VISIT_NOT_FOUND", version: next.version };
    });
  }
}
