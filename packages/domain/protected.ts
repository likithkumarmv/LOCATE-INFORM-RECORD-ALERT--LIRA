import type { Role } from "../contracts/model.js";

/** Only these roles see a protected heir's contact state (V8, S03); every such view is audited. */
export const protectedViewers: Role[] = ["CENTRAL_REVIEWER", "SAFETY_LEAD"];
export const seesProtected = (role: Role) => protectedViewers.includes(role);

/** Fields that reveal whether a protected heir was reached, how, or where; removed for everyone else. */
const hiddenFields = ["channelPlan", "contactStatus", "identityTier", "heardAt", "flags", "language"] as const;

/** After a distress key, the desk must see an ordinary pending file, never the word "protected". */
export function maskDuress<T extends { protected: boolean; contactStatus: string; duressAt?: string }>(person: T, role: Role): T {
  if (!person.duressAt || seesProtected(role)) return person;
  const rest: T & { channelPlan?: unknown } = { ...person };
  delete rest.channelPlan;
  return { ...rest, protected: false, contactStatus: "PENDING_PRIVATE_CONFIRMATION" } as T;
}

export function projectProtected<T extends { protected: boolean }>(view: T, role: Role): T | Omit<T, typeof hiddenFields[number]> {
  if (!view.protected || seesProtected(role)) return view;
  const copy: Record<string, unknown> = { ...view };
  for (const field of hiddenFields) delete copy[field];
  return copy as Omit<T, typeof hiddenFields[number]>;
}
