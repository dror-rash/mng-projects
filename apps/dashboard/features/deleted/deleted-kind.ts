/**
 * What can be deleted and restored (design rule 8): every delete is soft, and the Deleted page lists these
 * kinds. Workspaces are still deleted for good, and invite links are revoked, not deleted. `labelKey` is a key
 * in the `deletedKind` messages (ADR-0011).
 */
export const DELETED_KINDS = [
  { kind: "project", labelKey: "project" },
  { kind: "task", labelKey: "task" },
  { kind: "customer", labelKey: "customer" },
  { kind: "contact", labelKey: "contact" },
  { kind: "note", labelKey: "note" },
  { kind: "partner", labelKey: "partner" },
  { kind: "site", labelKey: "site" },
  { kind: "site_contact", labelKey: "siteContact" },
  { kind: "visit", labelKey: "visit" },
  { kind: "attachment", labelKey: "attachment" },
  { kind: "report", labelKey: "report" },
] as const;

export type DeletedKind = (typeof DELETED_KINDS)[number]["kind"];

export function parseDeletedKind(value: unknown): DeletedKind | null {
  return DELETED_KINDS.find((k) => k.kind === value)?.kind ?? null;
}

export type DeletedKindLabelKey = (typeof DELETED_KINDS)[number]["labelKey"];

export function deletedKindLabelKey(kind: DeletedKind): DeletedKindLabelKey {
  return DELETED_KINDS.find((k) => k.kind === kind)!.labelKey;
}
