export function trialInterviewAllowed(input: { signature: string; mode: string; step: string; token: string; callSid: string; accountSid: string; to: string;
  expectedAccountSid?: string; allowed: string[]; test?: { callSid: string; expiresAt: string; synthetic: boolean }; now: string }) {
  return !input.signature && input.mode === "HOSTED_FIXTURE" && ["voice", "gather"].includes(input.step) && /^[A-Za-z0-9_-]{32,128}$/.test(input.token)
    && input.test?.synthetic === true && input.test.expiresAt > input.now && /^CA[a-f0-9]{32}$/i.test(input.test.callSid)
    && input.test.callSid === input.callSid && input.accountSid === input.expectedAccountSid && input.allowed.includes(input.to);
}
