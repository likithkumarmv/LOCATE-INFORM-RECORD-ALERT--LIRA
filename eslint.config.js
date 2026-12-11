import tseslint from "typescript-eslint";
// V17: payment code must never reach outreach, readiness, alerts or files, so payment state cannot change who is contacted.
const outreachSide = ["**/outreach.js", "**/files.js", "**/alerts.js", "**/readiness.js", "**/domain/outreach.js", "**/statements.js", "**/contacts.js"];
export default tseslint.config(
  { ignores: ["dist/**", "artifacts/**", "node_modules/**", "**/node_modules/**"] },
  { files: ["**/*.ts"], extends: [tseslint.configs.recommended] },
  { files: ["apps/api/payments.ts", "apps/api/adapters/payments.ts", "packages/domain/payments.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [{ group: outreachSide, message: "V17: payment code must not import outreach, readiness, alerts or files." }] }] } },
);
