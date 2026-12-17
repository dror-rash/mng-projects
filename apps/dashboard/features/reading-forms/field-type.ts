/**
 * The types of a reading form's field (task 060; Photo comes after the POC). The database's
 * `form_field_type_check` lists the same values. `labelKey` is a key in the `fieldType` messages (ADR-0011).
 */
export const FIELD_TYPES = [
  { type: "number", labelKey: "number" },
  { type: "text", labelKey: "text" },
  { type: "yes_no", labelKey: "yesNo" },
  { type: "choice", labelKey: "choice" },
  { type: "date", labelKey: "date" },
] as const;

export type FieldType = (typeof FIELD_TYPES)[number]["type"];

export type FieldTypeLabelKey = (typeof FIELD_TYPES)[number]["labelKey"];

/** What the add-field form offers first. */
export const DEFAULT_FIELD_TYPE: FieldType = "number";

/** How a stored type the app doesn't know shows. */
const UNKNOWN_FIELD_TYPE: FieldType = "text";

export function parseFieldType(value: unknown): FieldType | null {
  return FIELD_TYPES.find((t) => t.type === value)?.type ?? null;
}

/** The `fieldType` message key for a stored type (an unknown one shows as Text). */
export function fieldTypeLabelKey(value: string): FieldTypeLabelKey {
  const type = parseFieldType(value) ?? UNKNOWN_FIELD_TYPE;
  return FIELD_TYPES.find((t) => t.type === type)!.labelKey;
}
