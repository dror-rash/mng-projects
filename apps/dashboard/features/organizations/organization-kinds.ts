/**
 * Kinds of organization in the directory (ADR-0004). Add a kind here, then give it pages;
 * project and task links work for every kind without a schema change. `labelKey` and `pluralKey` are keys in
 * the `organizationKind` messages (ADR-0011).
 */
export const ORGANIZATION_KINDS = [{ kind: "customer", labelKey: "customer", pluralKey: "customers" }] as const;

export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number]["kind"];

/**
 * Relationship status, shared by every kind, in lifecycle order. `labelKey` is a key in the
 * `organizationStatus` messages (ADR-0011): the caller translates it.
 */
export const ORGANIZATION_STATUSES = [
  { status: "lead", labelKey: "lead" },
  { status: "active", labelKey: "active" },
  { status: "past", labelKey: "past" },
] as const;

export type OrganizationStatus = (typeof ORGANIZATION_STATUSES)[number]["status"];

export type OrganizationStatusLabelKey = (typeof ORGANIZATION_STATUSES)[number]["labelKey"];

export function parseOrganizationStatus(value: unknown): OrganizationStatus | null {
  return ORGANIZATION_STATUSES.find((s) => s.status === value)?.status ?? null;
}

/** The message key of a stored status; an unknown one reads as `active`, the column's default. */
export function organizationStatusLabelKey(value: string): OrganizationStatusLabelKey {
  return (ORGANIZATION_STATUSES.find((s) => s.status === value) ?? ORGANIZATION_STATUSES[1]).labelKey;
}
