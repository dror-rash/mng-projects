/**
 * Roles per workspace membership (ADR-0006). A `partner` membership also names a partner company. A
 * `worker` is an internal technician who sees only the projects whose crew they're on (task 056, ADR-0008).
 * `labelKey` is a key in the `role` messages (ADR-0011, task 099): labels are for display only, the stored
 * roles and their parsing don't depend on them.
 */
export const WORKSPACE_ROLES = [
  { role: "admin", labelKey: "admin" },
  { role: "auditor", labelKey: "auditor" },
  { role: "worker", labelKey: "worker" },
  { role: "partner", labelKey: "partner" },
] as const;

export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number]["role"];

export type WorkspaceRoleLabelKey = (typeof WORKSPACE_ROLES)[number]["labelKey"];

export function parseWorkspaceRole(value: unknown): WorkspaceRole | null {
  return WORKSPACE_ROLES.find((r) => r.role === value)?.role ?? null;
}

/** The roles an admin gives without a partner company; a partner's user is a `RoleChoice` with one. */
export const ASSIGNABLE_ROLES = WORKSPACE_ROLES.filter((r) => r.role !== "partner");

export type AssignableRole = Exclude<WorkspaceRole, "partner">;

export function parseAssignableRole(value: unknown): AssignableRole | null {
  const role = parseWorkspaceRole(value);
  return role && role !== "partner" ? role : null;
}

/**
 * What an admin chooses for an invite link or a member (one select): Admin, Auditor, Worker, or a partner
 * company's user. The server still checks that the partner is one of the workspace's.
 */
export type RoleChoice = { role: AssignableRole; partnerId: null } | { role: "partner"; partnerId: string };

const PARTNER_PREFIX = "partner:";

/** The select option value for a role: `admin`, `auditor`, `worker` or `partner:<partner id>`. */
export function roleChoiceValue(role: string, partnerId: string | null): string {
  return role === "partner" && partnerId ? `${PARTNER_PREFIX}${partnerId}` : role;
}

export function parseRoleChoice(value: unknown): RoleChoice | null {
  if (typeof value === "string" && value.startsWith(PARTNER_PREFIX)) {
    const partnerId = value.slice(PARTNER_PREFIX.length);
    return partnerId ? { role: "partner", partnerId } : null;
  }
  const role = parseAssignableRole(value);
  return role ? { role, partnerId: null } : null;
}

/**
 * A role as people read it, as a key in the `role` messages and its values: "Partner: Northwind"
 * (`partnerOf`) for a partner's user, just "Partner" without the name. Translate with `t(key, values)`.
 */
export function roleChoiceMessage(
  role: string,
  partnerName: string | null,
): { key: WorkspaceRoleLabelKey } | { key: "partnerOf"; values: { name: string } } {
  return role === "partner" && partnerName ? { key: "partnerOf", values: { name: partnerName } } : { key: workspaceRoleLabelKey(role) };
}

export type RoleChoiceMessage = ReturnType<typeof roleChoiceMessage>;

/** A `roleChoiceMessage` in the page's language, with `t` the `role` messages' translator. */
export function roleChoiceText(t: (key: string, values?: { name: string }) => string, message: RoleChoiceMessage): string {
  return "values" in message ? t(message.key, message.values) : t(message.key);
}

/** A stored role, with anything unknown read as the least privileged one (auditor: sees, never changes). */
export function normalizeWorkspaceRole(value: unknown): WorkspaceRole {
  return parseWorkspaceRole(value) ?? "auditor";
}

/** The message key of a stored role; an unknown one reads as auditor, like `normalizeWorkspaceRole`. */
export function workspaceRoleLabelKey(value: string): WorkspaceRoleLabelKey {
  return WORKSPACE_ROLES.find((r) => r.role === normalizeWorkspaceRole(value))!.labelKey;
}

/**
 * Whether a workspace still has an admin after `change`: a new role for `userId`, or `null` when they
 * leave or are removed. A workspace must always keep at least one admin (ADR-0005).
 */
export function keepsAnAdmin(
  members: { userId: string; role: string }[],
  change: { userId: string; role: WorkspaceRole | null },
): boolean {
  return members.some((m) => (m.userId === change.userId ? change.role : m.role) === "admin");
}
