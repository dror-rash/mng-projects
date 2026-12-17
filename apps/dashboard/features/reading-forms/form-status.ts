/**
 * A reading form's status (task 060), in lifecycle order: Draft → Published → Archived, never back. The
 * database's `form_template_status_check` lists the same values and its trigger keeps them moving forward.
 * `labelKey` is a key in the `formStatus` messages (ADR-0011): the caller translates it.
 */
export const FORM_STATUSES = [
  { status: "draft", labelKey: "draft" },
  { status: "published", labelKey: "published" },
  { status: "archived", labelKey: "archived" },
] as const;

export type FormStatus = (typeof FORM_STATUSES)[number]["status"];

export type FormStatusLabelKey = (typeof FORM_STATUSES)[number]["labelKey"];

/** An unknown stored status reads as Archived: nothing offers to change it. */
const UNKNOWN_STATUS: FormStatus = "archived";

export function parseFormStatus(value: unknown): FormStatus | null {
  return FORM_STATUSES.find((s) => s.status === value)?.status ?? null;
}

/** A stored status, or Archived for one the app doesn't know. */
export function formStatusOf(value: string): FormStatus {
  return parseFormStatus(value) ?? UNKNOWN_STATUS;
}

/** The `formStatus` message key for a stored status (an unknown one shows as Archived). */
export function formStatusLabelKey(value: string): FormStatusLabelKey {
  const status = formStatusOf(value);
  return FORM_STATUSES.find((s) => s.status === status)!.labelKey;
}
