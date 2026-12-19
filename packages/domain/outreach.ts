import type { AttemptChannel, ContactAttempt, ContactStatus, Person } from "../contracts/model.js";

/** Internal ladder defaults (spec 5.1); every number here is configurable per deployment. Minutes are IST minutes of the day. */
export interface LadderSettings { pushWindow: [number, number]; callbackWindow: [number, number]; maxSms: number; maxCalls: number; costCapPaise: number; headsUpMinutes: number; retryMinutes: number }
export const defaultLadder: LadderSettings = { pushWindow: [600, 1140], callbackWindow: [480, 1260], maxSms: 1, maxCalls: 2, costCapPaise: 150_000, headsUpMinutes: 10, retryMinutes: 1440 };
/** Rough internal cost per attempt, used only for the neutral-payer cap; never shown to or charged to the applicant (V17). */
export const attemptCostPaise: Record<AttemptChannel, number> = {
  SMS_HEADSUP: 25, SMS_INFO: 25, PUSH_CALL: 200, CALLBACK: 200, IN_PERSON: 20_000, LETTER: 4_100, OPERATOR_CALL: 500 };

export type LadderStep = "IN_PERSON" | "SMS_HEADSUP" | "PUSH_CALL" | "ALTERNATE_NUMBER_REQUEST" | "LETTER" | "IN_PERSON_ESCALATION";
export type LadderAction = { kind: LadderStep; at: string } | { kind: "HANDOFF_NEUTRAL_FUND" | "CALLBACK_ONLY" | "STOP" };

const day = 86_400_000, istOffset = 330 * 60_000;
const plus = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();
/** The same instant if it lies inside the IST window, else the next window opening. */
export function inWindow(iso: string, [from, to]: [number, number]) {
  const local = Date.parse(iso) + istOffset;
  const minute = Math.floor((local % day) / 60_000);
  if (minute >= from && minute < to) return iso;
  const midnight = Math.floor(local / day) * day - istOffset;
  return new Date(midnight + (from + (minute >= to ? 1440 : 0)) * 60_000).toISOString();
}

/** Calls that used one of the heir's two turns. */
export const callsUsed = (attempts: ContactAttempt[]) => { const calls = attempts.filter(row => row.channel === "PUSH_CALL"), failed = calls.filter(row => row.outcome === "FAILED").length; return calls.length - Math.min(failed, 2); };
const preConsent = new Set<AttemptChannel>(["SMS_HEADSUP", "SMS_INFO", "PUSH_CALL"]);
/** V9: before consent, at most one SMS and two pushed calls per person, ever. Heir-initiated callbacks and visits are not capped. */
export function contactGuard(attempts: ContactAttempt[], channel: AttemptChannel, consented: boolean, settings = defaultLadder): boolean {
  if (consented || !preConsent.has(channel)) return true;
  const sms = attempts.filter(row => row.channel === "SMS_HEADSUP" || row.channel === "SMS_INFO").length;
  const calls = callsUsed(attempts);
  return channel === "PUSH_CALL" ? calls < settings.maxCalls : sms < settings.maxSms;
}

const finished: ContactStatus[] = ["DECLINED_CONTACT", "NOT_REACHED_NOT_INFORMED", "HEARD_CONFIRMED", "HEARD_DISPUTED", "OBJECTION_PENDING"];

/**
 * The earliest pending ladder step for one person. Pure: the caller executes it when `at` has come, else schedules it.
 * Nothing here ever marks a person NOT_REACHED (that takes two humans, V15) and cost only hands off, never closes (T76).
 */
export function nextAction(input: { person: Person; attempts: ContactAttempt[]; hasNumber: boolean; consented: boolean; now: string; settings?: LadderSettings }): LadderAction {
  const { person, attempts, hasNumber } = input;
  const settings = input.settings ?? defaultLadder;
  if (person.dnc || person.heardAt || finished.includes(person.contactStatus) || person.alive.state === "DEATH_VERIFIED" || !person.ladder) return { kind: "STOP" };
  // A timeout or process restart can leave provider acceptance unknown. A reviewer must reconcile it before another call is planned.
  if (attempts.some(attempt => (attempt.channel === "PUSH_CALL" || attempt.channel === "CALLBACK") && attempt.startedAt && !attempt.endedAt)) return { kind: "CALLBACK_ONLY" };
  // A committed SMS may have been accepted even when the process failed before recording the provider response.
  if (attempts.some(attempt => attempt.channel === "SMS_HEADSUP" && attempt.startedAt && !attempt.endedAt && !attempt.providerRefHash)) return { kind: "CALLBACK_ONLY" };
  if (person.ladder.handedOffAt) return { kind: "CALLBACK_ONLY" };
  if (person.ladder.spentPaise >= settings.costCapPaise) return { kind: "HANDOFF_NEUTRAL_FUND" };
  const start = person.ladder.startedAt;
  const count = (channel: AttemptChannel) => attempts.filter(row => row.channel === channel).length;
  const candidates: { kind: LadderStep; at: string }[] = [];
  if (person.channelPlan === "IN_PERSON_DAY0" && count("IN_PERSON") === 0) candidates.push({ kind: "IN_PERSON", at: start });
  // Protected heirs get no pushed calls or letters: someone else may hold that phone or read that post.
  // No pushed calls to someone who has no phone of their own: another person would answer.
  if (hasNumber && !person.protected && person.ownPhone !== false && callsUsed(attempts) < settings.maxCalls && contactGuard(attempts, "PUSH_CALL", input.consented, settings)) {
    const last = attempts.filter(row => row.channel === "PUSH_CALL").at(-1);
    const callAt = inWindow(last ? plus(last.scheduledAt, settings.retryMinutes) : start, settings.pushWindow);
    const headsUp = attempts.filter(row => row.channel === "SMS_HEADSUP").at(-1);
    if (contactGuard(attempts, "SMS_HEADSUP", input.consented, settings) && (!headsUp || (last && headsUp.scheduledAt <= last.scheduledAt))) {
      candidates.push({ kind: "SMS_HEADSUP", at: callAt });
    } else {
      // A demo first call can follow an unavailable SMS immediately. Real heads-ups and retries keep their delay.
      const delay = person.ladder.fastDemoFirstCall && !last && headsUp?.outcome === "NOT_SENT" ? 0 : settings.headsUpMinutes;
      candidates.push({ kind: "PUSH_CALL", at: headsUp && (!last || headsUp.scheduledAt > last.scheduledAt) ? plus(headsUp.scheduledAt, delay) : callAt });
    }
  }
  if (!person.ladder.alternateRequestedAt) candidates.push({ kind: "ALTERNATE_NUMBER_REQUEST", at: plus(start, 2 * 1440) });
  if (!person.protected && count("LETTER") === 0) candidates.push({ kind: "LETTER", at: plus(start, 3 * 1440) });
  if (count("IN_PERSON") < (person.channelPlan === "IN_PERSON_DAY0" ? 2 : 1)) candidates.push({ kind: "IN_PERSON_ESCALATION", at: plus(start, 5 * 1440) });
  const next = candidates.sort((a, b) => a.at.localeCompare(b.at))[0];
  return next ?? { kind: "CALLBACK_ONLY" };
}

/**
 * "Saying no takes one key; saying yes has to be proven." A clean yes is counted only after the heir presses the key the
 * question names. It is one of 2 to 7, never 1, so pressing 1 all the way through confirms nothing.
 */
export const checkKey = (attemptId: string) => [...attemptId].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 6 + 2 as 2 | 3 | 4 | 5 | 6 | 7;

/** No dead ends: what happens next for one heir, and when. Null only when there is nothing left to do. */
export function nextStep(input: Parameters<typeof nextAction>[0]): { code: string; at?: string } | null {
  const { person, attempts } = input;
  if (person.contactStatus === "HEARD_CONFIRMED" || person.alive.state === "DEATH_VERIFIED") return null;
  if (person.contactStatus === "HEARD_DISPUTED" || person.contactStatus === "OBJECTION_PENDING") return { code: "NEXT_REVIEW_OBJECTION" };
  if (person.contactStatus === "DECLINED_CONTACT") return { code: "NEXT_NO_CONTACT" };
  if (person.contactStatus === "NOT_REACHED_NOT_INFORMED") return { code: "NEXT_SHOWN_NOT_INFORMED" };
  if (person.contactStatus === "PENDING_PRIVATE_CONFIRMATION") return { code: "NEXT_PRIVATE_VISIT" };
  const visit = attempts.find(row => row.channel === "IN_PERSON" && row.outcome === "QUEUED");
  if (visit) return { code: "NEXT_VISIT_DUE", at: visit.scheduledAt };
  const action = nextAction(input);
  if ("at" in action) return { code: action.kind, at: action.at };
  if (action.kind === "HANDOFF_NEUTRAL_FUND") return { code: "NEXT_NEUTRAL_FUND" };
  return { code: person.heardAt ? "NEXT_ASK_AGAIN" : "NEXT_TWO_STAFF" };
}

/** When a heir's missed call is returned: within 15 minutes, inside 08:00–21:00 IST, else at the next opening. */
export const callbackAt = (now: string, settings = defaultLadder) => inWindow(plus(now, 5), settings.callbackWindow);

/** Status after a completed readback (V2: nothing else ever sets heard). Statements refine this in M4. */
export function heardStatus(answers: Partial<Record<"MISSING" | "WRONG", string>>): ContactStatus {
  const values = Object.values(answers);
  if (values.includes("DISPUTE")) return "OBJECTION_PENDING";
  return values.some(value => value === "MISSING_PERSON" || value === "WRONG") ? "HEARD_DISPUTED" : "HEARD_CONFIRMED";
}
