import type { Role } from "../contracts/model.js";

/** Only these roles see a protected heir's contact state (V8, S03); every such view is audited. */
export const protectedViewers: Role[] = ["CENTRAL_REVIEWER", "SAFETY_LEAD"];
export const seesProtected = (role: Role) => protectedViewers.includes(role);

/** Fields that reveal whether a protected heir was reached, how, or where; removed for everyone else. */
const hiddenFields = ["channelPlan", "contactStatus", "identityTier", "heardAt", "flags", "language"] as const;

export function projectProtected<T extends { protected: boolean }>(view: T, role: Role): T | Omit<T, typeof hiddenFields[number]> {
  if (!view.protected || seesProtected(role)) return view;
  const copy: Record<string, unknown> = { ...view };
  for (const field of hiddenFields) delete copy[field];
  return copy as Omit<T, typeof hiddenFields[number]>;
}
