import type { FastifyInstance } from "fastify";
import type { FakeTelephony } from "../api/adapters/telephony/fake.js";

/** How a fictional heir behaves when LIRA calls (spec 7.2): fixture personas, no real people. */
export type Persona =
  | "NO_ANSWER" | "BUSY" | "PRESS_9" | "CONFIRMS" | "SAYS_MISSING" | "DISPUTES" | "HANGS_UP_BEFORE_READBACK" | "DECLINES_CONSENT" | "SPEAKS_ANSWERS";
const digitsFor: Record<Exclude<Persona, "NO_ANSWER" | "BUSY" | "HANGS_UP_BEFORE_READBACK">, string[]> = {
  PRESS_9: ["9"],
  CONFIRMS: ["1", "1", "1", "1", "1"],
  SAYS_MISSING: ["1", "2", "1", "1", "1"],
  DISPUTES: ["1", "3", "1", "1", "1"],
  DECLINES_CONSENT: ["1", "1", "1", "1", "2"],
  // Says "yes" aloud at both items instead of pressing a key.
  SPEAKS_ANSWERS: ["1", "spoken", "spoken", "1", "1"],
};

/** Plays every call the fake telephony started since the last run, through the public webhooks. */
export class MockPhone {
  private played = 0;
  constructor(private readonly app: FastifyInstance, private readonly telephony: FakeTelephony, private readonly token: string,
    private readonly personas: Record<string, Persona>) {}

  private post(path: string, payload: Record<string, unknown>) {
    return this.app.inject({ method: "POST", url: "/v1/telephony/fake/" + path, headers: { "x-lira-webhook-token": this.token }, payload });
  }

  async run() {
    const outcomes: { to: string; persona: Persona; prompts: string[] }[] = [];
    while (this.played < this.telephony.calls.length) {
      const call = this.telephony.calls[this.played++]!;
      const persona = this.personas[call.to] ?? "NO_ANSWER";
      const prompts: string[] = [];
      if (persona === "NO_ANSWER" || persona === "BUSY") {
        await this.post("status", { attemptToken: call.attemptToken, status: persona === "BUSY" ? "busy" : "no-answer" });
      } else {
        const keys = persona === "HANGS_UP_BEFORE_READBACK" ? ["1", "1"] : digitsFor[persona];
        let reply = await this.post("gather", { attemptToken: call.attemptToken });
        prompts.push(reply.json().prompt);
        for (let index = 0; index < keys.length && !reply.json().done; index++) {
          // The proven-yes question names its own key; a persona that confirms presses it.
          const asked = /^CHECK_PRESS_([2-7])$/.exec(reply.json().prompt)?.[1];
          const digits = asked ?? keys[index]!;
          if (asked) index--;
          reply = await this.post("gather", digits === "spoken" ? { attemptToken: call.attemptToken, spoken: true } : { attemptToken: call.attemptToken, digits });
          prompts.push(reply.json().prompt);
        }
        await this.post("status", { attemptToken: call.attemptToken, status: "completed" });
      }
      outcomes.push({ to: call.to, persona, prompts });
    }
    return outcomes;
  }

  /** A heir giving a missed call (callback request) or texting STOP. */
  missedCall(from: string, org: string, kind: "MISSED_CALL" | "OPT_OUT" = "MISSED_CALL") {
    return this.post("inbound", { from, org, kind });
  }
}
